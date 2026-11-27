export type UserRole = 'SALESMAN' | 'ADMIN' | 'PRODUCTION_SUPERVISOR' | 'OWNER';

export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  role_display: string;
  is_active: boolean;
  date_joined?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface UnitOfMeasure {
  id: number;
  code: string;
  name: string;
  category: 'WEIGHT' | 'VOLUME' | 'COUNT';
  base_unit_code: string;
  multiplier_to_base: string;
}

export interface GSTTaxSlab {
  id: number;
  name: string;
  hsn_code: string;
  rate_pct: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  item_type: 'RAW_MATERIAL' | 'PACKAGING' | 'FINISHED_GOOD';
  pack_size: string;
  uom: number;
  uom_code: string;
  uom_name: string;
  uom_category: string;
  gst_slab: number | null;
  gst_rate_pct: string | null;
  hsn_code: string | null;
  selling_price: string;
  standard_cost: string;
  reorder_level: string;
  packets_per_carton: number;
  image_url: string;
  is_active: boolean;
  stock_on_hand: string;
  weighted_avg_cost: string;
}

export interface PriceListEntry {
  id: number;
  product: number;
  product_name: string;
  product_sku: string;
  customer_type: 'ALL' | 'RETAILER' | 'DISTRIBUTOR';
  unit_price: string;
  effective_from: string;
  is_active: boolean;
}

export interface Customer {
  id: number;
  code: string;
  name: string;
  customer_type: 'RETAILER' | 'DISTRIBUTOR';
  customer_type_display: string;
  gstin: string;
  state: string;
  state_code: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  credit_limit: string;
  is_active: boolean;
}

export interface Supplier {
  id: number;
  code: string;
  name: string;
  gstin: string;
  state: string;
  state_code: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  is_active: boolean;
}

export interface StockBalance {
  id: number;
  product: number;
  product_sku: string;
  product_name: string;
  item_type: 'RAW_MATERIAL' | 'PACKAGING' | 'FINISHED_GOOD';
  uom_code: string;
  quantity_on_hand: string;
  weighted_avg_cost: string;
  total_value: string;
  reorder_level: string;
  updated_at: string;
}

export interface StockLedgerEntry {
  id: number;
  product: number;
  product_sku: string;
  product_name: string;
  item_type: string;
  uom_code: string;
  movement_type: string;
  quantity_delta: string;
  unit_cost: string;
  total_cost: string;
  balance_after: string;
  avg_cost_after: string;
  reference_type: string;
  reference_id: number | null;
  reference_number: string;
  notes: string;
  created_by_name: string;
  created_at: string;
}

export interface PurchaseOrderItem {
  id: number;
  product: number;
  product_sku: string;
  product_name: string;
  item_type: string;
  quantity_ordered: string;
  quantity_received: string;
  uom: number;
  uom_code: string;
  unit_price: string;
  line_total: string;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  supplier: number;
  supplier_code: string;
  supplier_name: string;
  order_date: string;
  expected_date: string | null;
  status: 'DRAFT' | 'RECEIVED' | 'CANCELLED';
  total_amount: string;
  notes: string;
  created_by_name: string;
  received_by_name: string;
  received_at: string | null;
  items: PurchaseOrderItem[];
}

export interface BOMItem {
  id: number;
  material: number;
  material_sku: string;
  material_name: string;
  material_role: 'RAW_MATERIAL' | 'PACKAGING';
  standard_qty: string;
  uom: number;
  uom_code: string;
}

export interface BOM {
  id: number;
  finished_product: number;
  finished_product_name: string;
  version_number: number;
  version_label: string;
  batch_size: string;
  expected_output_qty: string;
  output_uom: number;
  output_uom_code: string;
  variance_tolerance_pct: string;
  is_active: boolean;
  notes: string;
  items: BOMItem[];
}

export interface MaterialConsumption {
  id: number;
  material: number;
  material_sku: string;
  material_name: string;
  material_role: 'RAW_MATERIAL' | 'PACKAGING';
  planned_qty: string;
  actual_qty: string;
  uom: number;
  uom_code: string;
  variance_qty: string;
  variance_pct: string;
  is_variance_flagged: boolean;
  unit_cost_at_issue: string;
  total_cost: string;
}

export interface ProductionCostSheet {
  id: number;
  production_run: number;
  run_number: string;
  run_date: string;
  finished_product_name: string;
  bom_version: string;
  raw_material_cost: string;
  packaging_cost: string;
  damaged_packaging_cost: string;
  labour_cost: string;
  utility_cost: string;
  total_production_cost: string;
  good_output_qty: string;
  cost_per_good_packet: string;
  selling_price_per_packet: string;
  estimated_gross_margin_per_packet: string;
  estimated_gross_margin_pct: string;
  methodology_notes: string;
  updated_at: string;
}

export interface ProductionRun {
  id: number;
  run_number: string;
  bom: number;
  bom_version: string;
  variance_tolerance_pct: string;
  finished_product: number;
  finished_product_name: string;
  run_date: string;
  planned_batches: string;
  expected_output_qty: string;
  actual_good_output: string;
  damaged_packaging_qty: string;
  cartons_used: string;
  yield_variance_pct: string;
  wastage_pct: string;
  is_variance_flagged: boolean;
  status: 'PLANNED' | 'IN_PROGRESS' | 'POSTED';
  notes: string;
  consumptions: MaterialConsumption[];
  cost_sheet: ProductionCostSheet | null;
  posted_at: string | null;
}

export interface SalesOrderItem {
  id: number;
  product: number;
  product_sku: string;
  product_name: string;
  quantity: string;
  uom: number;
  uom_code: string;
  unit_price: string;
  gst_rate_pct: string;
  taxable_amount: string;
  gst_amount: string;
  line_total: string;
}

export interface SalesOrderStockCheck {
  sufficient: boolean;
  shortages: Array<{
    product_id: number;
    product_name: string;
    requested_qty: string;
    available_qty: string;
    shortage_qty: string;
    uom_code: string;
  }>;
}

export interface SalesOrder {
  id: number;
  order_number: string;
  customer: number;
  customer_name: string;
  customer_state: string;
  customer_type: string;
  salesman: number;
  salesman_name: string;
  order_date: string;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'INVOICED' | 'DISPATCHED';
  subtotal: string;
  gst_total: string;
  grand_total: string;
  rejection_reason: string;
  notes: string;
  invoice_id: number | null;
  invoice_number: string | null;
  stock_check: SalesOrderStockCheck;
  items: SalesOrderItem[];
}

export interface TaxInvoice {
  id: number;
  invoice_number: string;
  financial_year: string;
  sales_order: number;
  order_number: string;
  order_status: string;
  customer: number;
  customer_name: string;
  customer_gstin: string;
  invoice_date: string;
  supply_type: 'INTRA_STATE' | 'INTER_STATE';
  place_of_supply: string;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  total_gst: string;
  grand_total: string;
  paid_amount: string;
  outstanding_amount: string;
  status: 'POSTED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';
  cancellation_reason: string;
  items: SalesOrderItem[];
}

export interface PaymentReceipt {
  id: number;
  receipt_number: string;
  invoice: number;
  invoice_number: string;
  invoice_grand_total: string;
  invoice_outstanding: string;
  customer: number;
  customer_name: string;
  payment_date: string;
  amount: string;
  payment_mode: 'NEFT' | 'RTGS' | 'UPI' | 'CASH' | 'CHEQUE';
  reference_no: string;
  notes: string;
  recorded_by_name: string;
}

export interface CustomerAgeingRow {
  customer_id: number;
  customer_code: string;
  customer_name: string;
  customer_type: string;
  state: string;
  invoice_count: number;
  total_invoiced: string;
  total_paid: string;
  total_outstanding: string;
  bucket_0_30: string;
  bucket_31_60: string;
  bucket_61_90: string;
  bucket_90_plus: string;
}

export interface AuditLogEntry {
  id: number;
  username: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  entity_ref: string;
  old_values: Record<string, unknown>;
  new_values: Record<string, unknown>;
  created_at: string;
}

export interface ReportPayload {
  title: string;
  columns: string[];
  rows: string[][];
}
