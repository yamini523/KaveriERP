import { useAuth } from '../context/AuthContext';

interface PrintLetterheadProps {
  title: string;
  subtitle?: string;
}

export function PrintLetterhead({ title, subtitle }: PrintLetterheadProps) {
  const { user } = useAuth();
  const timestamp = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="print-only mb-4 pb-3 border-b-2 border-slate-800">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="font-display text-lg font-bold text-slate-900">
            Kaveri Traditional Foods Pvt. Ltd.
          </div>
          <div className="text-[11px] text-slate-600">
            Plot 14, SIDCO Food Processing Park, Thanjavur, Tamil Nadu - 613006 · GSTIN: 33AABCK4821M1Z5
          </div>
        </div>
        <div className="text-right text-[10px] text-slate-600 font-mono">
          <div>Printed: {timestamp}</div>
          {user && (
            <div>
              Prepared by: {user.full_name} ({user.role})
            </div>
          )}
        </div>
      </div>
      <div className="mt-2.5 flex items-baseline justify-between gap-4">
        <h2 className="font-display text-base font-bold text-slate-900">{title}</h2>
        {subtitle && <span className="text-[11px] font-mono text-slate-600">{subtitle}</span>}
      </div>
    </div>
  );
}
