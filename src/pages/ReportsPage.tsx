import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import { formatReportCell } from '../utils/formatters';
import type { ReportPayload } from '../types/erp';

const REPORT_DEFS = [
  { key: 'sales-register', label: '1. Sales Register', supervisorAllowed: false },
  { key: 'customer-sales', label: '2. Customer-wise Sales', supervisorAllowed: false },
  { key: 'product-sales', label: '3. Product-wise Sales', supervisorAllowed: false },
  { key: 'gst-summary', label: '4. GST Summary', supervisorAllowed: false },
  { key: 'purchase-register', label: '5. Purchase Register', supervisorAllowed: false },
  { key: 'raw-material-stock', label: '6. Raw-Material Stock Summary', supervisorAllowed: true },
  { key: 'finished-goods-stock', label: '7. Finished-Goods Stock Summary', supervisorAllowed: true },
  { key: 'stock-ledger', label: '8. Stock Movement Ledger', supervisorAllowed: true },
  { key: 'production-variance', label: '9. Production & Variance Report', supervisorAllowed: true },
  { key: 'cost-per-packet', label: '10. Cost-Per-Packet Report', supervisorAllowed: false },
  { key: 'collections-outstanding', label: '11. Collections & Outstanding', supervisorAllowed: false },
  { key: 'production-consumption', label: '12. Production Material Consumption', supervisorAllowed: true },
];

export function ReportsPage() {
  const { user } = useAuth();
  const availableReports = REPORT_DEFS.filter(
    (r) => user?.role !== 'PRODUCTION_SUPERVISOR' || r.supervisorAllowed
  );

  const [reportKey, setReportKey] = useState(availableReports[0]?.key || 'sales-register');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exportErr, setExportErr] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report', reportKey, startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);
      const q = params.toString() ? `?${params.toString()}` : '';
      return (await apiClient.get<ReportPayload>(`/reports/${reportKey}/${q}`)).data;
    },
  });

  const handleExport = async (fmt: 'csv' | 'xlsx' | 'pdf') => {
    setExportErr('');
    try {
      const params = new URLSearchParams({ export: fmt });
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);
      const resp = await apiClient.get(`/reports/${reportKey}/?${params.toString()}`, { responseType: 'blob' });
      const blob = new Blob([resp.data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportKey}.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportErr(extractApiError(err, `Failed to export ${fmt.toUpperCase()}`));
    }
  };

  const periodLabel =
    startDate || endDate ? `Period: ${startDate || 'Start'} to ${endDate || 'Present'}` : 'Period: All Records';

  return (
    <div className="space-y-6 print-landscape">
      <PrintLetterhead title={data?.title || 'Operational Report'} subtitle={periodLabel} />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Accounting & Operational Reports</h2>
          <p className="text-sm text-slate-500">Date-filterable registers, GST summaries, stock valuations, variance, and costing exports</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {exportErr && (
        <div className="no-print">
          <ErrorBanner message={exportErr} />
        </div>
      )}

      {/* Report Selector & Date Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end no-print">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">Report Type</label>
          <select
            value={reportKey}
            onChange={(e) => setReportKey(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          >
            {availableReports.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between no-print">
          <h3 className="text-sm font-semibold text-slate-900">{data?.title || 'Report'}</h3>
          <span className="text-xs font-mono text-slate-500">{data?.rows.length ?? 0} rows</span>
        </div>
        {isLoading ? (
          <TableLoadingState />
        ) : isError ? (
          <div className="p-4">
            <ErrorBanner message={extractApiError(error)} />
          </div>
        ) : !data || data.rows.length === 0 ? (
          <EmptyState title="No records in selected range" description="Adjust date filters or post transactions to populate this report." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  {data.columns.map((col) => (
                    <th key={col} className="px-4 py-3 text-left font-medium whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {row.map((cell, ci) => {
                      const formatted = formatReportCell(cell);
                      const isNumericLike = /^-?\d[\d.,]*%?$/.test(cell.trim());
                      return (
                        <td
                          key={ci}
                          className={`px-4 py-2.5 text-slate-700 whitespace-nowrap ${
                            isNumericLike ? 'font-mono tabular-nums text-right' : ''
                          }`}
                        >
                          {formatted}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="print-only mt-4 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
        <span>KaveriERP Audit & Financial Reporting</span>
        <span>Total Records: {data?.rows.length ?? 0}</span>
      </div>
    </div>
  );
}
