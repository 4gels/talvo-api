// ═══════════════════════════════════════════════════════════════
// ✅ استعادة عاجلة: مستأجر ELMASA (id=10) + فرع حسام رياض (id=1)
// بنفس البيانات القديمة حرفيًا من Neon
// ✅ + تمديد الاشتراك 20 سنة (للمستأجر والفرع معًا)
// التشغيل: npx ts-node scripts/seed-elmasa.ts
// Idempotent: آمن يتعاد — البيانات الأصلية محمية، والمدة بتتحدث دايمًا
// ═══════════════════════════════════════════════════════════════
import 'dotenv/config';
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'talvo';

// ✅ منطقة أمان: أي بيانات جديدة تتعمل قبل الترحيل هتاخد IDs من 10001+
const SAFE_ID_FLOOR = 10000;

// ✅ التواريخ UTC بالظبط زي ما Prisma كان مخزنها
const d = (iso: string) => new Date(iso);

// ═══════════════════════════════════════════
// ✅ ✅ ✅ مدة الاشتراك الجديدة: 20 سنة من النهاردة
// الأصلية كانت: 2029-02-14 (779 يوم)
// الجديدة:      2046-12-28 (7305 يوم ≈ 20 سنة)
// 💡 لو عايزها 20 سنة فوق المدة الأصلية بدل من النهاردة:
//    خليها d('2049-02-14T09:06:21.141Z')  → 8084 يوم
// ═══════════════════════════════════════════
const SUBSCRIPTION_EXPIRY = d('2046-12-28T09:06:21.141Z');

// ═══════════════════════════════════════════
// ✅ المستأجر — نفس صف Neon بالظبط
// (subscription_expiry و updated_at بيتحددوا تحت في مرحلة التحديث)
// ═══════════════════════════════════════════
const TENANT = {
  _id: 10,
  name: 'ELMASA',
  arabic_name: 'الماسة',
  license_key: '097DF40C067152A975753C356FE14B7D',
  db_name: 'tenant_097df40c',
  phone: '01090533218',
  email: 'info@tech-company.com',
  address: 'منيا القمح، الشرقية، مصر',
  tax_number: null,
  commercial_register: null,
  currency: 'EGP',
  timezone: 'Africa/Cairo',
  logo_path: null,
  is_active: true,
  max_users: 20,
  max_storage_mb: 100,
  subscription_plan: 'enterprise',

  // ✅ الصلاحيات
  can_manage_products: true,
  can_manage_sales: true,
  can_manage_purchases: true,
  can_manage_inventory: true,
  can_manage_customers: true,
  can_manage_suppliers: true,
  can_manage_employees: true,
  can_manage_reports: true,
  can_manage_settings: false,
  can_manage_backup: false,
  can_export_data: false,
  can_import_data: false,
  can_manage_roles: false,
  can_view_audit_log: false,

  total_users: 0,
  total_storage_used_mb: 0,
  last_activity: null,
  created_at: d('2026-08-29T09:06:21.143Z'),
  last_login: null,

  // ✅ السيرفر (null زي القديم بالظبط)
  is_primary_server: null,
  primary_server_url: null,
  primary_server_ip: null,
  primary_server_port: null,
  is_online: null,
  last_heartbeat: null,

  // ✅ المزامنة (نفس الـ sync_id القديم)
  sync_id: '754cd738-5779-429d-a6d6-a90be47a468c',
  is_deleted: false,
  sync_status: 'pending',
  synced_at: null,

  // ✅ Nebula (null زي القديم)
  nebula_enabled: null,
  nebula_lighthouse_ip: null,
  nebula_lighthouse_port: null,
  nebula_network: null,
  nebula_public_ip: null,
  nebula_last_sync: null,

  // ✅ المتجر
  shop_url: null,
  shop_enabled: null,
  shop_subscription_status: 'none',
  shop_subscription_start: null,
  shop_subscription_end: null,
  shop_subscription_plan: null,
  shop_slug: null,
};

// ═══════════════════════════════════════════
// ✅ الفرع — نفس صف Neon بالظبط (23 حقل)
// (مالوش مدة انتهاء خاصة — بياخد مدة المستأجر تلقائيًا)
// ═══════════════════════════════════════════
const BRANCH = {
  _id: 1,
  tenant_id: 10, // ✅ العلاقة المقدسة: الفرع تابع للماسة
  branch_code: 'BR-10-FC126537',
  branch_name: 'فرع حسام رياض',
  arabic_name: 'فرع حسام رياض',
  is_active: true,
  is_online: true,
  last_seen: d('2026-11-07T16:46:13.829Z'),
  last_login: null,
  device_name: null,
  device_ip: null,
  total_users: 0,
  created_at: d('2026-10-22T20:00:43.798Z'),
  updated_at: d('2026-11-11T15:49:28.242Z'),
  sync_id: 'cmuuo28q500016vkto9peja98',
  is_deleted: false,
  sync_status: 'pending',
  synced_at: null,
  nebula_device_id: null,
  nebula_vpn_ip: null,
  nebula_cert_issued: false,
  nebula_cert_issued_at: null,
  nebula_join_password_hash: null,
};

async function main() {
  if (!uri) throw new Error('MONGODB_URI is not set in .env');
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);

  console.log(`🚀 استعادة ELMASA على قاعدة: ${dbName}`);
  console.log('══════════════════════════════════════════');

  try {
    // ✅ 1) المستأجر
    // $setOnInsert → باقي البيانات تتكتب بس لو المستأجر جديد (حماية الحالة الحية)
    // $set         → المدة تتحدث دايمًا (سواء جديد أو موجود بالفعل)
    const { _id: tId, ...tenantDoc } = TENANT;
    const t = await db.collection('tenants').updateOne(
      { _id: tId as any },
      {
        $setOnInsert: tenantDoc,
        $set: {
          subscription_expiry: SUBSCRIPTION_EXPIRY,
          updated_at: new Date(),
        },
      },
      { upsert: true }
    );
    console.log(t.upsertedCount
      ? '✅ المستأجر ELMASA اتعمل (id=10)'
      : 'ℹ️ المستأجر موجود بالفعل — البيانات محفوظة والمدة اتحدّثت');

    // ✅ 2) الفرع
    const { _id: bId, ...branchDoc } = BRANCH;
    const b = await db.collection('branches').updateOne(
      { _id: bId as any },
      { $setOnInsert: branchDoc },
      { upsert: true }
    );
    console.log(b.upsertedCount
      ? '✅ الفرع "فرع حسام رياض" اتعمل (id=1, tenant_id=10)'
      : 'ℹ️ الفرع موجود بالفعل — متلمسش');
  } catch (e: any) {
    if (e?.code === 11000) {
      console.error('❌ فيه مستند بنفس المفتاح الفريد (license_key أو branch_code) بس بـ id مختلف!');
      console.error('   متعملش حاجة تانية — ابعتلي الحالة دي الأول.');
      process.exit(1);
    }
    throw e;
  }

  // ✅ 3) العدّادات
  const bump = (name: string, seq: number) =>
    db.collection('counters').updateOne(
      { _id: name as any },
      { $max: { seq } }, // ✅ مش هيرجع لورا أبدًا
      { upsert: true }
    );

  await bump('tenants', 10);
  await bump('branches', 1);

  if (SAFE_ID_FLOOR > 0) {
    for (const c of ['tenants', 'users', 'branches', 'shop_subscription_logs']) {
      await bump(c, SAFE_ID_FLOOR);
    }
    console.log(`🛡️ منطقة أمان مفعلة: البيانات الجديدة هتاخد IDs من ${SAFE_ID_FLOOR + 1}+`);
  }

  // ✅ 4) تحقق نهائي
  const tenant: any = await db.collection('tenants').findOne({ license_key: TENANT.license_key });
  const branch: any = await db.collection('branches').findOne({ branch_code: BRANCH.branch_code });

  if (!tenant || !branch || branch.tenant_id !== tenant._id) {
    throw new Error('التحقق فشل — العلاقة مش سليمة!');
  }

  const daysLeft = Math.ceil(
    (new Date(tenant.subscription_expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );

  console.log('══════════════════════════════════════════');
  console.log(`🎉 تمام: ${tenant.name} (id=${tenant._id}) ← ${branch.branch_name} (id=${branch._id})`);
  console.log(`   المفتاح: ${tenant.license_key}`);
  console.log(`   الاشتراك: ${tenant.subscription_plan} لغاية ${tenant.subscription_expiry.toISOString()}`);
  console.log(`   ⏳ فاضل ${daysLeft} يوم (≈ ${(daysLeft / 365).toFixed(1)} سنة)`);
  console.log(`   ✅ الفرع ساري تلقائيًا لحد نفس التاريخ`);

  await client.close();
}

main().catch((err) => {
  console.error('❌ فشل:', err.message || err);
  process.exit(1);
});