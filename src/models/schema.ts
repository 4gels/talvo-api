// ═══════════════════════════════════════════════════════════════
// ✅ تعريف كل الموديلات كـ JSON خفيف — بديل schema.prisma
// نفس أسماء الجداول (@@map) ونفس القيم الافتراضية حرفيًا
// مفيش أي ORM تقيل — مجرد تعريفات defaults + علاقات
// ═══════════════════════════════════════════════════════════════
import { cuid } from '../utils/cuid';

export interface RelationDef {
  model: string;       // اسم الموديل في MODELS
  localField: string;  // حقل الـ FK في المستند الحالي
}

export interface ModelDef {
  collection: string;
  autoId: boolean;     // هل له id رقمي auto-increment؟
  updatedAt: boolean;  // هل له updated_at بيتحدث تلقائيًا (@updatedAt)؟
  defaults: () => Record<string, any>;
  relations?: Record<string, RelationDef>;
}

// ── أدوات مختصرة ──
const nul = (...keys: string[]) => Object.fromEntries(keys.map((k) => [k, null]));
const zero = (...keys: string[]) => Object.fromEntries(keys.map((k) => [k, 0]));
const sync = () => ({ sync_id: cuid(), is_deleted: false, sync_status: 'pending', synced_at: null });
const stamps = () => ({ created_at: new Date(), updated_at: new Date() });
const created = () => ({ created_at: new Date() });

export const MODELS: Record<string, ModelDef> = {

  // =============================================
  // ✅ 1. المستأجرين والمستخدمين
  // =============================================
  tenant: {
    collection: 'tenants', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('arabic_name', 'phone', 'email', 'address', 'tax_number', 'commercial_register',
        'logo_path', 'subscription_expiry', 'last_activity', 'last_login',
        'primary_server_url', 'primary_server_ip',
        'nebula_lighthouse_ip', 'nebula_network', 'nebula_public_ip', 'nebula_last_sync',
        'shop_url', 'shop_slug', 'shop_subscription_start', 'shop_subscription_end', 'shop_subscription_plan'),
      ...zero('total_users', 'total_storage_used_mb'),
      currency: 'EGP', timezone: 'Africa/Cairo',
      is_active: true, max_users: 5, max_storage_mb: 100, subscription_plan: 'basic',
      can_manage_products: true, can_manage_sales: true, can_manage_purchases: true,
      can_manage_inventory: true, can_manage_customers: true, can_manage_suppliers: true,
      can_manage_employees: true, can_manage_reports: true,
      can_manage_settings: false, can_manage_backup: false,
      can_export_data: false, can_import_data: false,
      can_manage_roles: false, can_view_audit_log: false,
      is_primary_server: false, primary_server_port: 5000, is_online: false, last_heartbeat: null,
      nebula_enabled: false, nebula_lighthouse_port: 4242,
      shop_enabled: false, shop_subscription_status: 'none',
    }),
  },

  branch: {
    collection: 'branches', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('arabic_name', 'last_seen', 'last_login', 'device_name', 'device_ip',
        'nebula_device_id', 'nebula_vpn_ip', 'nebula_cert_issued_at', 'nebula_join_password_hash',
        'bound_device_id'), // ✅ جديد: معرف الجهاز المرتبط
      is_active: true, is_online: false, total_users: 0, nebula_cert_issued: false,
    }),
    relations: { tenant: { model: 'tenant', localField: 'tenant_id' } },
  },

  user: {
    collection: 'users', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(),
      ...nul('last_login', 'employee_id', 'role_id', 'tenant_id'),
      is_active: true, is_admin: false, is_system_admin_flag: false,
    }),
    relations: {
      tenant: { model: 'tenant', localField: 'tenant_id' },
      role: { model: 'role', localField: 'role_id' },
    },
  },

  role: {
    collection: 'roles', autoId: true, updatedAt: false,
    defaults: () => ({ ...sync(), description: null }),
  },

  permission: {
    collection: 'permissions', autoId: true, updatedAt: false,
    defaults: () => ({ ...sync(), description: null }),
  },

  userPermission: {
    collection: 'user_permissions', autoId: false, updatedAt: false,
    defaults: () => ({}),
  },

  rolePermission: {
    collection: 'role_permissions', autoId: false, updatedAt: false,
    defaults: () => ({}),
  },

  // =============================================
  // ✅ 2. الموظفين
  // =============================================
  employee: {
    collection: 'employees', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('arabic_name', 'position', 'department', 'phone', 'email', 'hire_date', 'salary',
        'address', 'notes', 'birth_date', 'gender', 'national_id', 'social_insurance_number',
        'bank_account', 'iban', 'emergency_contact', 'emergency_phone', 'contract_type',
        'contract_start_date', 'contract_end_date', 'supervisor_id', 'company_id'),
      is_active: true, vacation_balance: 0, sick_leave_balance: 0, performance_rating: 3,
    }),
  },

  // =============================================
  // ✅ 3. المخازن والفئات والمنتجات
  // =============================================
  warehouse: {
    collection: 'warehouses', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('arabic_name', 'address', 'phone', 'manager', 'notes', 'company_id', 'manager_id'),
      is_active: true, is_default: false,
    }),
  },

  warehouseEmployee: {
    collection: 'warehouse_employees', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), assigned_at: new Date(), updated_at: new Date(),
      role: 'staff', is_active: true, assigned_by: null,
    }),
  },

  category: {
    collection: 'categories', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...nul('arabic_name', 'parent_id', 'description', 'company_id'), is_active: true,
    }),
  },

  product: {
    collection: 'products', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('arabic_name', 'barcode', 'serial_number', 'image_path', 'image_url', 'description',
        'category_id', 'supplier_id', 'default_shelf_life', 'unit', 'last_price_update',
        'manufacturer', 'model', 'location', 'default_warehouse_id', 'company_id',
        'responsible_employee_id', 'product_discount_tier_id', 'barcode_local', 'barcode_international',
        'thumbnail_path', 'box', 'audience', 'promoter', 'packet',
        'offer_start_date', 'offer_end_date', 'offer_description', 'created_by'),
      ...zero('quantity', 'min_quantity', 'max_quantity', 'reorder_level',
        'purchase_price', 'price_wholesale', 'price_half_wholesale', 'price_retail',
        'price_contract', 'price_public', 'price_rep', 'price_company',
        'weight', 'length', 'width', 'height', 'tax_rate', 'avg_cost',
        'discount_percent', 'discount_fixed', 'expected_profit_percent', 'expected_profit_amount', 'offer_price'),
      storage_type: 'local', track_batches: true, is_active: true, tax_inclusive: false,
      use_tier_pricing: false, has_discount: false, discount_type: 'percentage', has_offer: false,
    }),
  },

  productBatch: {
    collection: 'product_batches', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('supplier_id', 'purchase_invoice_id', 'notes', 'warehouse_id', 'company_id'),
      ...zero('purchase_price', 'avg_cost', 'tax_rate'),
      is_active: true,
    }),
  },

  productDiscountTier: {
    collection: 'product_discount_tiers', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(), ...nul('arabic_name', 'company_id'),
      min_quantity: 0, max_quantity: 0, discount_type: 'percentage', discount_value: 0, is_active: true,
    }),
  },

  // =============================================
  // ✅ 4. الموردين والعملاء والشركات
  // =============================================
  supplier: {
    collection: 'suppliers', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(),
      ...nul('arabic_name', 'contact_person', 'phone', 'email', 'address', 'tax_number', 'notes',
        'company_id', 'responsible_employee_id', 'website', 'fax', 'commercial_register',
        'tax_card', 'bank_account', 'iban', 'tier', 'last_purchase_date', 'discount_tier_id'),
      ...zero('balance', 'total_purchases', 'purchase_count', 'default_discount_percent'),
      is_active: true, supplier_type: 'local', rating: 3, default_payment_terms: 30,
      is_vip: false, dealing_type: 'retail', use_tier_pricing: false,
    }),
  },

  profitTier: {
    collection: 'profit_tiers', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(), ...nul('arabic_name', 'description'),
      profit_percent: 0, days: 0, dealing_type: 'retail', is_active: true,
    }),
  },

  overdueTier: {
    collection: 'overdue_tiers', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(), ...nul('arabic_name', 'description'),
      days_from: 1, days_to: 7, increase_percent: 0, dealing_type: 'retail', is_active: true,
    }),
  },

  customer: {
    collection: 'customers', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(),
      ...nul('arabic_name', 'phone', 'email', 'address', 'tax_number', 'notes',
        'company_id', 'responsible_employee_id', 'tier', 'last_purchase_date',
        'discount_tier_id', 'profit_tier_id', 'discount_policy_id', 'internal_notes'),
      ...zero('balance', 'credit_limit', 'total_purchases', 'purchase_count',
        'custom_price_percentage', 'default_discount_percent', 'bonus_points', 'bonus_balance'),
      is_active: true, customer_type: 'individual', is_vip: false, is_new: true,
      dealing_type: 'retail', use_tier_pricing: false, price_calculation_method: 'wholesale',
      payment_method: 'cash', payment_terms_days: 0, default_discount_type: 'percentage',
    }),
  },

  discountTier: {
    collection: 'discount_tiers', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('arabic_name', 'description', 'product_ids', 'company_id'),
      ...zero('min_purchases', 'max_purchases', 'min_quantity', 'max_quantity', 'discount_value', 'priority'),
      discount_type: 'percentage', auto_update: true, dealing_type: 'retail',
      is_vip: false, apply_to_all_products: true, is_active: true,
    }),
  },

  customerBonus: {
    collection: 'customer_bonuses', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('description', 'expiry_date', 'used_at', 'source_type', 'source_id'),
      bonus_value: 0, is_used: false,
    }),
  },

  company: {
    collection: 'companies', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('arabic_name', 'phone', 'email', 'address', 'tax_number', 'commercial_register', 'notes', 'last_purchase_date'),
      ...zero('balance', 'credit_limit', 'default_discount_percent', 'total_purchases', 'total_payments'),
      is_active: true, currency: 'EGP', default_payment_terms: 30, default_payment_type: 'both',
      inventory_turnover_days: 30, rating: 3,
    }),
  },

  companyPayment: {
    collection: 'company_payments', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(), payment_date: new Date(),
      ...nul('payment_type', 'reference_number', 'notes', 'user_id'),
    }),
  },

  companyPurchaseHistory: {
    collection: 'company_purchase_history', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(), purchase_date: new Date(),
      ...nul('invoice_number', 'due_date', 'notes', 'user_id'),
      ...zero('discount_amount', 'paid_amount', 'remaining_amount'),
      payment_terms: 30, status: 'pending',
    }),
  },

  companyProduct: {
    collection: 'company_products', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('last_purchase_date', 'external_product_name', 'external_product_id', 'external_barcode', 'notes'),
      ...zero('purchase_price', 'last_purchase_price', 'total_quantity_purchased', 'avg_storage_days', 'expected_profit_percent'),
      is_external: false, performance_rating: 'pending',
    }),
  },

  // =============================================
  // ✅ 5. الفواتير والمشتريات والمبيعات
  // =============================================
  saleInvoice: {
    collection: 'sale_invoices', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(), invoice_date: new Date(),
      ...nul('customer_id', 'user_id', 'payment_type', 'notes', 'merged_into_id',
        'delivery_date', 'payment_due_date', 'payment_terms', 'shipping_address', 'billing_address',
        'shipping_method', 'tracking_number', 'approved_by', 'approved_at',
        'cancelled_by', 'cancelled_at', 'cancellation_reason', 'discount_tier_id',
        'company_id', 'responsible_employee_id', 'due_date', 'overdue_tier_id', 'last_overdue_check'),
      ...zero('subtotal', 'discount', 'tax', 'total', 'paid', 'remaining',
        'bonus_applied', 'bonus_points_earned', 'total_profit', 'total_cost', 'tax_rate',
        'overdue_days', 'overdue_percent', 'original_total'),
      status: 'pending', invoice_type: 'sales', currency: 'EGP', exchange_rate: 1,
      discount_type: 'fixed', has_overdue_applied: false,
    }),
  },

  saleInvoiceItem: {
    collection: 'sale_invoice_items', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('batch_id', 'batch_number', 'expiry_date', 'warehouse_id', 'item_notes',
        'overdue_tier_id_applied', 'overdue_applied_at'),
      ...zero('quantity', 'unit_price', 'discount', 'total', 'tax_amount', 'discount_percentage',
        'total_before_tax', 'total_after_tax', 'return_quantity', 'cost_price',
        'profit_amount', 'profit_percent', 'customer_discount_amount', 'tier_discount_amount',
        'product_discount_amount', 'price_before_discount', 'discount_rate',
        'original_unit_price', 'overdue_unit_price', 'overdue_percent_applied'),
      price_type_used: 'retail', has_overdue_applied: false,
    }),
  },

  purchaseInvoice: {
    collection: 'purchase_invoices', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(), invoice_date: new Date(),
      ...nul('supplier_id', 'user_id', 'payment_type', 'notes',
        'delivery_date', 'payment_due_date', 'payment_terms', 'shipping_address', 'billing_address',
        'shipping_method', 'tracking_number', 'approved_by', 'approved_at',
        'cancelled_by', 'cancelled_at', 'cancellation_reason', 'company_id',
        'responsible_employee_id', 'due_date', 'po_number', 'expected_delivery_date',
        'delivery_terms', 'payment_terms_text', 'authorized_by', 'authorized_at',
        'original_invoice_id', 'return_reason', 'received_at', 'received_by'),
      ...zero('subtotal', 'discount', 'tax', 'total', 'paid', 'remaining',
        'profit_margin', 'tax_rate', 'total_cost', 'expected_profit'),
      status: 'pending', invoice_type: 'purchase', currency: 'EGP', exchange_rate: 1,
      discount_type: 'fixed', is_return: false, is_received: false,
    }),
  },

  purchaseInvoiceItem: {
    collection: 'purchase_invoice_items', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('warehouse_id', 'item_notes', 'batch_number', 'expiry_date'),
      ...zero('quantity', 'unit_price', 'discount', 'total', 'tax_amount', 'discount_percentage',
        'total_before_tax', 'total_after_tax', 'return_quantity', 'cost_price',
        'expected_profit', 'expected_profit_percent', 'received_quantity'),
      quality_status: 'pending',
    }),
  },

  // =============================================
  // ✅ 6. المرتجعات والحركات
  // =============================================
  salesReturn: {
    collection: 'sales_returns', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(), return_date: new Date(),
      ...nul('invoice_id', 'customer_id', 'reason', 'notes', 'user_id',
        'approved_by', 'approved_at', 'cancelled_by', 'cancelled_at', 'cancellation_reason',
        'company_id', 'responsible_employee_id'),
      total_amount: 0, status: 'pending', return_type: 'partial',
    }),
  },

  salesReturnItem: {
    collection: 'sales_return_items', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(),
      ...nul('batch_id', 'reason', 'batch_number', 'expiry_date', 'warehouse_id'),
      ...zero('quantity', 'unit_price', 'total'),
      condition: 'good',
    }),
  },

  purchaseReturn: {
    collection: 'purchase_returns', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(), return_date: new Date(),
      ...nul('invoice_id', 'supplier_id', 'reason', 'notes', 'user_id'),
      total_amount: 0, status: 'pending',
    }),
  },

  purchaseReturnItem: {
    collection: 'purchase_return_items', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...nul('batch_id', 'reason'), ...zero('quantity', 'unit_price', 'total'),
    }),
  },

  inventoryMovement: {
    collection: 'inventory_movements', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(), movement_date: new Date(),
      ...nul('batch_id', 'reference_type', 'reference_id', 'reference_number',
        'batch_number', 'expiry_date', 'from_warehouse_id', 'to_warehouse_id',
        'source_warehouse_id', 'dest_warehouse_id', 'adjustment_reason',
        'approved_by', 'approved_at', 'cancelled_by', 'cancelled_at', 'cancellation_reason',
        'customer_id', 'supplier_id', 'company_id', 'notes', 'user_id'),
      ...zero('unit_price', 'total_value', 'cost_price', 'profit_amount', 'profit_percent',
        'old_quantity', 'new_quantity'),
      status: 'completed',
    }),
  },

  // =============================================
  // ✅ 7. الطلبات والأنشطة والإعدادات
  // =============================================
  purchaseRequest: {
    collection: 'purchase_requests', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(), request_date: new Date(),
      ...nul('notes', 'best_supplier_id', 'user_id'),
      status: 'pending', price_comparison_done: false, best_price: 0,
    }),
  },

  purchaseRequestItem: {
    collection: 'purchase_request_items', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('competitor_prices', 'notes', 'best_supplier_id'),
      quantity: 1, suggested_price: 0, best_price: 0,
    }),
  },

  transactionType: {
    collection: 'transaction_types', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      icon: '📌', color: 'secondary', is_active: true,
      is_collection: false, is_refund: false, priority: 0,
    }),
  },

  activityLog: {
    collection: 'activity_logs', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), ...created(),
      ...nul('user_id', 'description', 'ip_address', 'user_agent', 'tenant_id'),
    }),
  },

  setting: {
    collection: 'settings', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('value', 'description', 'tenant_id'),
      group_name: 'general', is_public: false, is_encrypted: false,
    }),
  },

  customerTransaction: {
    collection: 'customer_transactions', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), transaction_date: new Date(),
      ...nul('reference_type', 'reference_id', 'description', 'user_id'),
    }),
  },

  customerDiscountPolicy: {
    collection: 'customer_discount_policies', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('description', 'customer_tier', 'category_ids', 'product_ids', 'start_date', 'end_date', 'company_id'),
      min_purchases: 0, min_quantity: 0, discount_type: 'percentage', discount_value: 0,
      apply_to_all: true, is_active: true,
    }),
  },

  treasuryTransaction: {
    collection: 'treasury_transactions', autoId: true, updatedAt: false,
    defaults: () => ({
      ...sync(), transaction_date: new Date(),
      ...nul('party_id', 'reference_type', 'reference_id', 'description', 'user_id'),
      ...zero('treasury_balance_before', 'treasury_balance_after', 'party_balance_before', 'party_balance_after'),
    }),
  },

  // =============================================
  // ✅ 8. المزامنة
  // =============================================
  syncQueue: {
    collection: 'sync_queue', autoId: true, updatedAt: true,
    defaults: () => ({
      ...sync(), ...stamps(),
      ...nul('public_id', 'error_message'),
      status: 'pending', retry_count: 0,
    }),
  },

  dataSyncQueue: {
    collection: 'data_sync_queue', autoId: true, updatedAt: true,
    defaults: () => ({
      ...nul('data_snapshot', 'error_message', 'synced_at', 'synced_at_field'),
      source: 'local', status: 'pending', retry_count: 0,
      created_at: new Date(), updated_at: new Date(),
      sync_id_field: cuid(), is_deleted: false, sync_status: 'pending',
    }),
  },

  syncConflict: {
    collection: 'sync_conflicts', autoId: true, updatedAt: true,
    defaults: () => ({
      ...nul('local_value', 'cloud_value', 'resolution', 'notes', 'resolved_by', 'resolved_at', 'synced_at'),
      status: 'pending',
      created_at: new Date(), updated_at: new Date(),
      sync_id_field: cuid(), is_deleted: false, sync_status: 'pending',
    }),
  },

  // =============================================
  // ✅ 9. اشتراكات المتجر
  // =============================================
  shopSubscriptionLog: {
    collection: 'shop_subscription_logs', autoId: true, updatedAt: true,
    defaults: () => ({
      ...stamps(),
      ...nul('payment_url', 'payment_reference', 'payment_method', 'start_date', 'end_date', 'paid_at'),
      currency: 'EGP', status: 'pending',
    }),
  },
};