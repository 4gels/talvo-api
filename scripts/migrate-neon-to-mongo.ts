// ═══════════════════════════════════════════════════════════════
// ✅ الترحيل من Neon (PostgreSQL) → MongoDB Atlas
// التشغيل:        npm run db:migrate
// المراجعة فقط:   npm run db:migrate -- --verify-only
// جداول معينة:    npm run db:migrate -- --only=customers,products
//
// - نفس الـ IDs الرقمية (id → _id)
// - نفس التواريخ (UTC بالمللي)
// - ✅ $setOnInsert: بيضيف الناقص بس — مش بيكتب فوق الموجود أبدًا
//   (يعني الماسة id=10 بمدتها الجديدة 2046 محمية تمامًا)
// - بيظبط counters على آخر id قديم ($max — مش بيرجع لورا)
// - Idempotent + قابل للاستكمال لو الحصة خلصت في النص
// ═══════════════════════════════════════════════════════════════
import 'dotenv/config';
import { Client, types } from 'pg';
import { MongoClient, Db } from 'mongodb';

// ─────────────────────────────────────────────
// ✅ ضبط قراءة الأنواع من Postgres بدقة
// ─────────────────────────────────────────────
// timestamp بدون منطقة زمنية — Prisma بيخزنها UTC
types.setTypeParser(1114, (v: string) => new Date(v.replace(' ', 'T') + 'Z'));
// timestamptz
types.setTypeParser(1184, (v: string) => new Date(v));
// numeric/decimal → number (shop_subscription_logs.amount)
types.setTypeParser(1700, (v: string) => parseFloat(v));

const BATCH_SIZE = 500;
const ARGS = process.argv.slice(2);
const VERIFY_ONLY = ARGS.includes('--verify-only');
const ONLY = (() => {
  const a = ARGS.find((x) => x.startsWith('--only='));
  return a ? a.split('=')[1].split(',').map((s) => s.trim()).filter(Boolean) : null;
})();

interface TableSpec {
  table: string;            // نفس الاسم في Postgres و Mongo
  compositeKey?: string[];  // جداول الربط (من غير id)
}

interface Result {
  table: string;
  pg: number;
  mongo: number;
  inserted: number;
  protected: number;
}

// ✅ كل الجداول بالترتيب المنطقي (45 جدول)
const TABLES: TableSpec[] = [
  { table: 'tenants' },
  { table: 'branches' },
  { table: 'users' },
  { table: 'roles' },
  { table: 'permissions' },
  { table: 'user_permissions', compositeKey: ['user_id', 'permission_id'] },
  { table: 'role_permissions', compositeKey: ['role_id', 'permission_id'] },
  { table: 'employees' },
  { table: 'warehouses' },
  { table: 'warehouse_employees' },
  { table: 'categories' },
  { table: 'products' },
  { table: 'product_batches' },
  { table: 'product_discount_tiers' },
  { table: 'suppliers' },
  { table: 'profit_tiers' },
  { table: 'overdue_tiers' },
  { table: 'customers' },
  { table: 'discount_tiers' },
  { table: 'customer_bonuses' },
  { table: 'companies' },
  { table: 'company_payments' },
  { table: 'company_purchase_history' },
  { table: 'company_products' },
  { table: 'sale_invoices' },
  { table: 'sale_invoice_items' },
  { table: 'purchase_invoices' },
  { table: 'purchase_invoice_items' },
  { table: 'sales_returns' },
  { table: 'sales_return_items' },
  { table: 'purchase_returns' },
  { table: 'purchase_return_items' },
  { table: 'inventory_movements' },
  { table: 'purchase_requests' },
  { table: 'purchase_request_items' },
  { table: 'transaction_types' },
  { table: 'activity_logs' },
  { table: 'settings' },
  { table: 'customer_transactions' },
  { table: 'customer_discount_policies' },
  { table: 'treasury_transactions' },
  { table: 'sync_queue' },
  { table: 'data_sync_queue' },
  { table: 'sync_conflicts' },
  { table: 'shop_subscription_logs' },
];

// ✅ نشيل sslmode من الـ URL عشان نتحكم في SSL يدويًا (وبنتجنب تحذير pg)
function normalizeNeonUrl(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete('sslmode');
    u.searchParams.delete('uselibpqcompat');
    return u.toString();
  } catch {
    return url;
  }
}

const isQuotaError = (msg: string) =>
  /quota|exceeded|suspend|compute time|too many connections/i.test(msg);

async function pgCount(pg: Client, table: string): Promise<number> {
  const r = await pg.query(`SELECT COUNT(*)::int AS c FROM "${table}"`);
  return r.rows[0].c;
}

// ─────────────────────────────────────────────
// ✅ ترحيل جدول واحد — بيضيف الناقص بس
// ─────────────────────────────────────────────
async function migrateTable(pg: Client, db: Db, spec: TableSpec): Promise<Result> {
  const col = db.collection(spec.table);
  const total = await pgCount(pg, spec.table);

  if (total === 0) {
    console.log(`⏭️  ${spec.table}: فاضي في Neon — تخطي`);
    return { table: spec.table, pg: 0, mongo: await col.countDocuments(), inserted: 0, protected: 0 };
  }

  let copied = 0;
  let inserted = 0;
  let maxId = 0;

  if (spec.compositeKey) {
    // ✅ جداول الربط: مفتاح مركب — من غير id رقمي
    const { rows } = await pg.query(`SELECT * FROM "${spec.table}"`);
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const chunk = rows.slice(i, i + BATCH_SIZE);
      const ops = chunk.map((row: any) => ({
        updateOne: {
          filter: Object.fromEntries(spec.compositeKey!.map((k) => [k, row[k]])),
          update: { $setOnInsert: row }, // ✅ بيضيف بس لو مش موجود
          upsert: true,
        },
      }));
      const r: any = await col.bulkWrite(ops as any, { ordered: false });
      inserted += r.upsertedCount || 0;
      copied += chunk.length;
    }
  } else {
    // ✅ دفعات keyset على الـ id — خفيفة على الذاكرة وعلى حصة Neon
    let lastId = 0;
    while (true) {
      const { rows } = await pg.query(
        `SELECT * FROM "${spec.table}" WHERE id > $1 ORDER BY id ASC LIMIT $2`,
        [lastId, BATCH_SIZE]
      );
      if (rows.length === 0) break;

      const ops = rows.map((row: any) => {
        const { id, ...rest } = row;
        return {
          updateOne: {
            filter: { _id: id },
            update: { $setOnInsert: rest }, // ✅ الموجود مش هيتكتب فوقه
            upsert: true,
          },
        };
      });
      const r: any = await col.bulkWrite(ops as any, { ordered: false });
      inserted += r.upsertedCount || 0;

      lastId = rows[rows.length - 1].id;
      maxId = lastId;
      copied += rows.length;
      process.stdout.write(`\r   📦 ${spec.table}: ${copied}/${total}`);
    }
    process.stdout.write('\n');

    // ✅ ظبط العدّاد على آخر id قديم ($max مش هيرجع لورا — منطقة الأمان محفوظة)
    if (maxId > 0) {
      await db.collection('counters').updateOne(
        { _id: spec.table as any },
        { $max: { seq: maxId } },
        { upsert: true }
      );
    }
  }

  const mongo = await col.countDocuments();
  const protectedCount = copied - inserted;
  console.log(
    `✅ ${spec.table}: PG=${total} → Mongo=${mongo} (جديد=${inserted}, محمي=${protectedCount})`
  );
  return { table: spec.table, pg: total, mongo, inserted, protected: protectedCount };
}

// ─────────────────────────────────────────────
// ✅ Main
// ─────────────────────────────────────────────
async function main() {
  const neonUrl = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;
  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB || 'talvo';

  if (!neonUrl) throw new Error('NEON_DATABASE_URL is not set in .env');
  if (!mongoUri) throw new Error('MONGODB_URI is not set in .env');

  const pg = new Client({
    connectionString: normalizeNeonUrl(neonUrl),
    ssl: { rejectUnauthorized: false }, // ✅ Neon يتطلب SSL
  });
  const mongo = new MongoClient(mongoUri);

  const cleanup = async () => {
    try { await pg.end(); } catch {}
    try { await mongo.close(); } catch {}
  };

  await pg.connect();
  await mongo.connect();
  const db = mongo.db(dbName);

  const targets = ONLY ? TABLES.filter((t) => ONLY.includes(t.table)) : TABLES;

  console.log(VERIFY_ONLY
    ? `🔍 وضع المراجعة فقط — قاعدة: ${dbName}`
    : `🚀 بدء الترحيل: Neon → MongoDB Atlas (${dbName})`);
  if (ONLY) console.log(`🎯 جداول محددة فقط: ${targets.map((t) => t.table).join(', ')}`);
  console.log('══════════════════════════════════════════');

  const results: Result[] = [];
  const completed: string[] = [];

  for (const spec of targets) {
    try {
      if (VERIFY_ONLY) {
        const pgC = await pgCount(pg, spec.table);
        const mongoC = await db.collection(spec.table).countDocuments();
        results.push({ table: spec.table, pg: pgC, mongo: mongoC, inserted: 0, protected: 0 });
      } else {
        results.push(await migrateTable(pg, db, spec));
      }
      completed.push(spec.table);
    } catch (e: any) {
      if (e?.code === '42P01') {
        // ✅ الجدول مش موجود في Neon
        console.log(`⚠️  ${spec.table}: غير موجود في Neon — تخطي`);
        results.push({
          table: spec.table, pg: 0,
          mongo: await db.collection(spec.table).countDocuments(),
          inserted: 0, protected: 0,
        });
        completed.push(spec.table);
        continue;
      }

      const msg = String(e?.message || e);
      console.error(`\n❌ فشل في جدول ${spec.table}: ${msg}`);

      if (isQuotaError(msg)) {
        console.error('⏳ السبب: حصة/ساعات Neon خلصت.');
        console.error(`✅ الجداول اللي خلصت قبل التوقف (${completed.length}): ${completed.join(', ') || 'ولا واحد'}`);
        console.error('💡 لما الحصة تتجدد عيد التشغيل — هيكمل من غير ما يكتب فوق الموجود.');
        console.error('   أو كمّل جداول معينة:  npm run db:migrate -- --only=customers,products');
      }

      await cleanup();
      process.exit(1);
    }
  }

  // ═══════════════════════════════════════════
  // ✅ تقرير التحقق النهائي
  // ═══════════════════════════════════════════
  console.log('\n══════════ 📋 تقرير التحقق ══════════');
  let allOk = true;
  let totalProtected = 0;

  for (const r of results) {
    totalProtected += r.protected;
    let mark = '✅';
    let note = '';

    if (r.mongo === r.pg) {
      mark = '✅';
    } else if (r.mongo > r.pg) {
      // ✅ طبيعي: بيانات جديدة اتعملت على Mongo قبل الترحيل (IDs من 10001+)
      mark = '🟡';
      note = `  (+${r.mongo - r.pg} بيانات جديدة)`;
    } else {
      mark = '❌';
      note = `  (ناقص ${r.pg - r.mongo})`;
      allOk = false;
    }

    console.log(
      `${mark} ${r.table.padEnd(30)} PG=${String(r.pg).padStart(6)}  Mongo=${String(r.mongo).padStart(6)}${note}`
    );
  }

  if (!VERIFY_ONLY && totalProtected > 0) {
    console.log(`\n🛡️ تم حماية ${totalProtected} مستند موجود مسبقًا (متكتبش فوقه)`);
  }

  // ✅ فحص خاص للماسة — نطمن إن المدة الجديدة محفوظة
  const t: any = await db.collection('tenants').findOne({ _id: 10 as any });
  const b: any = await db.collection('branches').findOne({ _id: 1 as any });
  if (t && b) {
    const exp = t.subscription_expiry instanceof Date
      ? t.subscription_expiry.toISOString()
      : String(t.subscription_expiry);
    console.log('\n══════════ 🛡️ فحص الماسة ══════════');
    console.log(`   ELMASA (id=${t._id}) — الاشتراك لغاية ${exp}`);
    console.log(`   الفرع (id=${b._id}) — ${b.branch_name} → tenant_id=${b.tenant_id} ✅`);
  }

  // ✅ عرض العدّادات
  if (!VERIFY_ONLY) {
    const counters = await db.collection('counters').find().toArray();
    if (counters.length) {
      console.log('\n══════════ 🔢 العدّادات (counters) ══════════');
      for (const c of counters.sort((a: any, b: any) => String(a._id).localeCompare(String(b._id)))) {
        console.log(`   ${String(c._id).padEnd(30)} seq=${c.seq}`);
      }
    }
  }

  await cleanup();

  if (!allOk) {
    console.log('\n❌ فيه جداول ناقصة! راجع التقرير فوق وعيد التشغيل.');
    process.exit(1);
  }

  console.log(VERIFY_ONLY
    ? '\n🎉 المراجعة تمام — مفيش بيانات ناقصة'
    : '\n🎉 الترحيل تم بنجاح — كل البيانات موجودة والمحمي محفوظ');
}

main().catch((err) => {
  console.error('❌ فشل الترحيل:', err.message || err);
  console.log('💡 لو السبب ساعات Neon: استنى تجديد الشهر الجاي وعيد التشغيل — السكريبت آمن يتعاد.');
  process.exit(1);
});