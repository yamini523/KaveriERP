const ACRONYMS = new Set([
  'PO',
  'GST',
  'CGST',
  'SGST',
  'IGST',
  'BOM',
  'FG',
  'RM',
  'UOM',
  'HSN',
  'NEFT',
  'RTGS',
  'UPI',
  'INR',
  'ERP',
  'SKU',
  'FY',
]);

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Factory Admin',
  OWNER: 'Owner / Accountant',
  PRODUCTION_SUPERVISOR: 'Production Supervisor',
  SALESMAN: 'Salesman',
};

const ITEM_TYPE_LABELS: Record<string, string> = {
  RAW_MATERIAL: 'Raw Material',
  PACKAGING: 'Packaging Material',
  FINISHED_GOOD: 'Finished Good',
};

const CUSTOMER_TYPE_LABELS: Record<string, string> = {
  ALL: 'All Customers',
  RETAILER: 'Retailer',
  DISTRIBUTOR: 'Distributor',
};

const SUPPLY_TYPE_LABELS: Record<string, string> = {
  INTRA_STATE: 'Intra-State',
  INTER_STATE: 'Inter-State',
};

const STATUS_LABELS: Record<string, string> = {
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  INVOICED: 'Invoiced',
  DISPATCHED: 'Dispatched',
  DRAFT: 'Draft',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
  PLANNED: 'Planned',
  IN_PROGRESS: 'In Progress',
  POSTED: 'Posted',
  PARTIALLY_PAID: 'Partially Paid',
  PAID: 'Paid',
};

const MOVEMENT_LABELS: Record<string, string> = {
  OPENING: 'Opening Balance',
  OPENING_BALANCE: 'Opening Balance',
  PURCHASE_RECEIPT: 'Purchase Receipt',
  PO_RECEIPT: 'Purchase Receipt',
  PRODUCTION_ISSUE: 'Production Issue',
  PRODUCTION_CONSUME: 'Production Issue',
  PRODUCTION_OUTPUT: 'Production Output',
  PACKAGING_ISSUE: 'Packaging Issue',
  PACKAGING_WASTAGE: 'Packaging Wastage',
  DAMAGED_PACKAGING: 'Damaged Packaging',
  WASTAGE: 'Wastage',
  SALES_DISPATCH: 'Sales Dispatch',
  SALES_RETURN: 'Sales Return',
  CONTROLLED_ADJUSTMENT: 'Controlled Adjustment',
  ADJUSTMENT: 'Stock Adjustment',
};

const PAYMENT_MODE_LABELS: Record<string, string> = {
  NEFT: 'NEFT',
  RTGS: 'RTGS',
  UPI: 'UPI',
  CASH: 'Cash',
  CHEQUE: 'Cheque',
};

const UOM_CATEGORY_LABELS: Record<string, string> = {
  WEIGHT: 'Weight',
  VOLUME: 'Volume',
  COUNT: 'Count',
};

export function formatEnumCode(code: string | null | undefined): string {
  if (!code) return '—';
  return code
    .split('_')
    .filter(Boolean)
    .map((word) => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function formatRole(role: string | null | undefined): string {
  if (!role) return '—';
  return ROLE_LABELS[role] || formatEnumCode(role);
}

export function formatItemType(itemType: string | null | undefined): string {
  if (!itemType) return '—';
  return ITEM_TYPE_LABELS[itemType] || formatEnumCode(itemType);
}

export function formatCustomerType(customerType: string | null | undefined): string {
  if (!customerType) return '—';
  return CUSTOMER_TYPE_LABELS[customerType] || formatEnumCode(customerType);
}

export function formatSupplyType(supplyType: string | null | undefined): string {
  if (!supplyType) return '—';
  return SUPPLY_TYPE_LABELS[supplyType] || formatEnumCode(supplyType);
}

export function formatStatus(status: string | null | undefined): string {
  if (!status) return '—';
  return STATUS_LABELS[status] || formatEnumCode(status);
}

export function formatMovementType(movementType: string | null | undefined): string {
  if (!movementType) return '—';
  return MOVEMENT_LABELS[movementType] || formatEnumCode(movementType);
}

export function formatPaymentMode(mode: string | null | undefined): string {
  if (!mode) return '—';
  return PAYMENT_MODE_LABELS[mode] || formatEnumCode(mode);
}

export function formatUomCategory(category: string | null | undefined): string {
  if (!category) return '—';
  return UOM_CATEGORY_LABELS[category] || formatEnumCode(category);
}

function formatAuditPrimitive(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') {
    if (ROLE_LABELS[val]) return ROLE_LABELS[val];
    if (STATUS_LABELS[val]) return STATUS_LABELS[val];
    if (ITEM_TYPE_LABELS[val]) return ITEM_TYPE_LABELS[val];
    if (SUPPLY_TYPE_LABELS[val]) return SUPPLY_TYPE_LABELS[val];
    return val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return 'None';
    return val
      .map((item) => {
        if (item && typeof item === 'object') {
          return Object.entries(item as Record<string, unknown>)
            .map(([k, v]) => `${formatEnumCode(k)}: ${formatAuditPrimitive(v)}`)
            .join(', ');
        }
        return formatAuditPrimitive(item);
      })
      .join(' | ');
  }
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => `${formatEnumCode(k)}: ${formatAuditPrimitive(v)}`)
      .join(', ');
  }
  return String(val);
}

export function formatAuditEntries(obj: Record<string, unknown> | null | undefined): Array<{ label: string; value: string }> {
  if (!obj || Object.keys(obj).length === 0) return [];
  return Object.entries(obj).map(([key, value]) => ({
    label: formatEnumCode(key),
    value: formatAuditPrimitive(value),
  }));
}

export function formatReportCell(value: string): string {
  if (!value) return '—';
  if (SUPPLY_TYPE_LABELS[value]) return SUPPLY_TYPE_LABELS[value];
  if (STATUS_LABELS[value]) return STATUS_LABELS[value];
  if (CUSTOMER_TYPE_LABELS[value]) return CUSTOMER_TYPE_LABELS[value];
  if (ITEM_TYPE_LABELS[value]) return ITEM_TYPE_LABELS[value];
  if (MOVEMENT_LABELS[value]) return MOVEMENT_LABELS[value];
  if (value === 'FLAGGED (>3%)') return 'Flagged (>3%)';
  if (value === 'OK') return 'Within Tolerance';
  return value;
}
