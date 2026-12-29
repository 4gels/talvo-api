// ═══════════════════════════════════════════════════════════════
// ✅ إنشاء الفهارس — نفس @unique و @@index بتاع schema.prisma
// يتشغل مرة واحدة: npm run db:indexes
// (آمن يتعاد تشغيله أكتر من مرة)
// ═══════════════════════════════════════════════════════════════
import 'dotenv/config';
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'talvo';

const idx = (key: any, options: any = {}) => ({ key, options });

// ✅ unique لحقول نصية (partial عشان تسمح بأكتر من null — نفس سلوك Postgres)
const uqS = (f: string) =>
  idx({ [f]: 1 }, { unique: true, partialFilterExpression: { [f]: { $type: 'string' } } });

// ✅ unique لحقول رقمية nullable
const uqN = (f: string) =>
  idx({ [f]: 1 }, { unique: true, partialFilterExpression: { [f]: { $type: 'number' } } });

const PLAN: Record<string, ReturnType<typeof idx>[]> = {
  tenants: [
    uqS('license_key'), uqS('db_name'), uqS('shop_slug'), uqS('sync_id'),
    idx({ is_deleted: 1, created_at: -1 }),
  ],
  branches: [
    uqS('branch_code'), uqS('sync_id'),
    idx({ tenant_id: 1, is_deleted: 1 }), 
    idx({ is_active: 1 }), 
    idx({ is_online: 1 }),
    idx({ bound_device_id: 1 }), // ✅ جديد: للتحقق السريع من الجهاز
  ],
  users: [
    uqS('username'), uqS('email'), uqN('employee_id'), uqS('sync_id'),
    idx({ tenant_id: 1 }), idx({ is_system_admin_flag: 1 }),
  ],
  roles: [uqS('name'), uqS('sync_id'), idx({ tenant_id: 1 })],
  permissions: [uqS('name'), uqS('sync_id')],
  user_permissions: [idx({ user_id: 1, permission_id: 1 }, { unique: true })],
  role_permissions: [idx({ role_id: 1, permission_id: 1 }, { unique: true })],
  employees: [
    uqS('employee_id'), uqS('national_id'), uqS('social_insurance_number'), uqS('sync_id'),
    idx({ tenant_id: 1 }),
  ],
  warehouses: [uqS('code'), uqN('manager_id'), uqS('sync_id'), idx({ tenant_id: 1 })],
  warehouse_employees: [idx({ warehouse_id: 1, employee_id: 1 }, { unique: true }), uqS('sync_id')],
  categories: [uqS('name'), uqS('sync_id')],
  products: [
    uqS('product_id'), uqS('barcode'), uqS('serial_number'),
    uqS('barcode_local'), uqS('barcode_international'), uqS('sync_id'),
    idx({ tenant_id: 1 }),
  ],
  product_batches: [uqS('sync_id'), idx({ product_id: 1 }), idx({ tenant_id: 1 })],
  product_discount_tiers: [uqS('sync_id')],
  suppliers: [uqS('supplier_id'), uqS('sync_id'), idx({ tenant_id: 1 })],
  profit_tiers: [uqS('sync_id')],
  overdue_tiers: [uqS('sync_id')],
  customers: [uqS('customer_id'), uqS('sync_id'), idx({ tenant_id: 1 })],
  discount_tiers: [uqS('sync_id')],
  customer_bonuses: [uqS('sync_id'), idx({ customer_id: 1 })],
  companies: [uqS('company_id'), uqS('sync_id')],
  company_payments: [uqS('payment_number'), uqS('sync_id'), idx({ company_id: 1 })],
  company_purchase_history: [uqS('sync_id'), idx({ company_id: 1 })],
  company_products: [uqS('sync_id'), idx({ company_id: 1, product_id: 1 })],
  sale_invoices: [
    uqS('invoice_number'), uqS('sync_id'),
    idx({ tenant_id: 1 }), idx({ customer_id: 1 }), idx({ status: 1 }),
  ],
  sale_invoice_items: [uqS('sync_id'), idx({ invoice_id: 1 })],
  purchase_invoices: [uqS('invoice_number'), uqS('sync_id'), idx({ tenant_id: 1 }), idx({ supplier_id: 1 })],
  purchase_invoice_items: [uqS('sync_id'), idx({ invoice_id: 1 })],
  sales_returns: [uqS('return_number'), uqS('sync_id'), idx({ invoice_id: 1 })],
  sales_return_items: [uqS('sync_id'), idx({ return_id: 1 })],
  purchase_returns: [uqS('return_number'), uqS('sync_id'), idx({ invoice_id: 1 })],
  purchase_return_items: [uqS('sync_id'), idx({ return_id: 1 })],
  inventory_movements: [uqS('sync_id'), idx({ product_id: 1 }), idx({ tenant_id: 1 })],
  purchase_requests: [uqS('request_number'), uqS('sync_id')],
  purchase_request_items: [uqS('sync_id'), idx({ request_id: 1 })],
  transaction_types: [uqS('name'), uqS('sync_id')],
  activity_logs: [uqS('sync_id'), idx({ tenant_id: 1 }), idx({ user_id: 1 })],
  settings: [
    idx({ key: 1, tenant_id: 1 }, {
      unique: true, name: 'uq_settings_key_tenant',
      partialFilterExpression: { tenant_id: { $type: 'number' } },
    }),
    uqS('sync_id'), idx({ tenant_id: 1 }), idx({ group_name: 1 }),
  ],
  customer_transactions: [uqS('sync_id'), idx({ customer_id: 1 })],
  customer_discount_policies: [uqS('sync_id')],
  treasury_transactions: [uqS('sync_id'), idx({ tenant_id: 1 }), idx({ party_id: 1 }), idx({ reference_id: 1 })],
  sync_queue: [uqS('sync_id'), idx({ product_id: 1 }), idx({ status: 1 })],
  data_sync_queue: [uqS('sync_id_field'), idx({ status: 1 }), idx({ sync_id: 1 })],
  sync_conflicts: [uqS('sync_id_field'), idx({ status: 1 }), idx({ sync_id: 1 })],
  shop_subscription_logs: [idx({ tenant_id: 1, created_at: -1 }), idx({ tenant_id: 1, status: 1 })],
};

async function main() {
  if (!uri) throw new Error('MONGODB_URI is not set');
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);

  console.log(`🚀 إنشاء الفهارس على قاعدة: ${dbName}`);
  for (const [collection, indexes] of Object.entries(PLAN)) {
    const specs = indexes.map((i) => ({ ...i.options, key: i.key }));
    await db.collection(collection).createIndexes(specs as any);
    console.log(`✅ ${collection}: ${indexes.length} فهرس`);
  }

  await client.close();
  console.log('🎉 تم إنشاء كل الفهارس بنجاح');
}

main().catch((err) => {
  console.error('❌ فشل إنشاء الفهارس:', err);
  process.exit(1);
});