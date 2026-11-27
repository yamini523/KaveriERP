import { AlertTriangle, CheckCircle2, Clock, FileCheck, Truck, XCircle } from 'lucide-react';

const STATUS_CONFIG: Record<string, { label: string; style: string; icon: 'check' | 'warn' | 'err' | 'clock' | 'truck' | 'doc' }> = {
  SUBMITTED: { label: 'Submitted', style: 'bg-amber-50 text-amber-800 border-amber-200', icon: 'clock' },
  APPROVED: { label: 'Approved', style: 'bg-sky-50 text-sky-800 border-sky-200', icon: 'check' },
  REJECTED: { label: 'Rejected', style: 'bg-rose-50 text-rose-800 border-rose-200', icon: 'err' },
  INVOICED: { label: 'Invoiced', style: 'bg-indigo-50 text-indigo-800 border-indigo-200', icon: 'doc' },
  DISPATCHED: { label: 'Dispatched', style: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: 'truck' },
  DRAFT: { label: 'Draft', style: 'bg-slate-100 text-slate-700 border-slate-200', icon: 'clock' },
  RECEIVED: { label: 'Received', style: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: 'check' },
  CANCELLED: { label: 'Cancelled', style: 'bg-rose-50 text-rose-800 border-rose-200', icon: 'err' },
  PLANNED: { label: 'Planned', style: 'bg-slate-100 text-slate-700 border-slate-200', icon: 'clock' },
  IN_PROGRESS: { label: 'In Progress', style: 'bg-amber-50 text-amber-800 border-amber-200', icon: 'clock' },
  POSTED: { label: 'Posted', style: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: 'check' },
  PARTIALLY_PAID: { label: 'Partially Paid', style: 'bg-amber-50 text-amber-800 border-amber-200', icon: 'warn' },
  PAID: { label: 'Paid', style: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: 'check' },
  VARIANCE_FLAG: { label: 'Variance >3%', style: 'bg-rose-50 text-rose-800 border-rose-200', icon: 'warn' },
  WITHIN_TOLERANCE: { label: 'Within Tolerance', style: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: 'check' },
};

export function StatusBadge({ status, labelOverride }: { status: string; labelOverride?: string }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status,
    style: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: 'doc' as const,
  };

  const Icon =
    cfg.icon === 'check'
      ? CheckCircle2
      : cfg.icon === 'warn'
        ? AlertTriangle
        : cfg.icon === 'err'
          ? XCircle
          : cfg.icon === 'truck'
            ? Truck
            : cfg.icon === 'doc'
              ? FileCheck
              : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${cfg.style}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}
