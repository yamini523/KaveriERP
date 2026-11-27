import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, Printer } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import type { PaginatedResponse, ProductionCostSheet } from '../types/erp';

export function CostingPage() {
  const { user } = useAuth();
  const canEditOverheads = user?.role === 'ADMIN' || user?.role === 'PRODUCTION_SUPERVISOR';
  const qc = useQueryClient();
  const [editingSheet, setEditingSheet] = useState<ProductionCostSheet | null>(null);
  const [labour, setLabour] = useState('1200');
  const [utility, setUtility] = useState('600');
  const [errMsg, setErrMsg] = useState('');

  const { data: sheets, isLoading, isError, error } = useQuery({
    queryKey: ['cost-sheets'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<ProductionCostSheet>>('/costing/sheets/?page_size=50')).data.results,
  });

  const updateOverheads = useMutation({
    mutationFn: async () => {
      if (!editingSheet) return;
      return (
        await apiClient.post(`/costing/sheets/runs/${editingSheet.production_run}/allocate-overheads/`, {
          labour_cost: Number(labour),
          utility_cost: Number(utility),
        })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cost-sheets'] });
      qc.invalidateQueries({ queryKey: ['production-runs'] });
      setEditingSheet(null);
      setErrMsg('');
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  return (
    <div className="space-y-6 print-landscape">
      <PrintLetterhead title="Production Batch Costing & Cost-Per-Packet Report" subtitle="Weighted-Average Material & Overhead Allocation" />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Production Batch Costing & Overheads</h2>
          <p className="text-sm text-slate-500">Weighted-average raw & packaging material valuation plus run-level labour and gas/power allocation</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Cost Sheets</span>
        </button>
      </div>

      {errMsg && (
        <div className="no-print">
          <ErrorBanner message={errMsg} />
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg p-5 text-xs text-slate-600 space-y-1 print-avoid-break">
        <div className="font-semibold text-slate-900 text-sm">Costing Methodology</div>
        <p>
          1. Raw materials and packaging materials are issued at their live <span className="font-medium text-slate-800">Weighted-Average Cost</span> from the Stock Ledger at the moment of production posting.
        </p>
        <p>
          2. Damaged packaging (e.g., torn pouches) is charged directly to the production batch packaging cost, increasing unit cost per good packet accurately.
        </p>
        <p>
          3. Run-level direct overheads (labour and gas/electricity) are allocated across <span className="font-medium text-slate-800">actual good output packets</span>: Cost/Packet = (RM + Packaging + Labour + Gas/Power) / Good Packets.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
        {isLoading ? (
          <TableLoadingState />
        ) : isError ? (
          <div className="p-4">
            <ErrorBanner message={extractApiError(error)} />
          </div>
        ) : (sheets || []).length === 0 ? (
          <EmptyState title="No cost sheets available" description="Post a production run to automatically generate its batch cost sheet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Run No</th>
                  <th className="px-4 py-3 text-left font-medium">Product</th>
                  <th className="px-4 py-3 text-right font-medium">RM Cost</th>
                  <th className="px-4 py-3 text-right font-medium">Pkg Cost</th>
                  <th className="px-4 py-3 text-right font-medium">Labour</th>
                  <th className="px-4 py-3 text-right font-medium">Gas / Power</th>
                  <th className="px-4 py-3 text-right font-medium">Total Cost</th>
                  <th className="px-4 py-3 text-right font-medium">Good Pkts</th>
                  <th className="px-4 py-3 text-right font-medium">Cost / Pkt</th>
                  <th className="px-4 py-3 text-right font-medium">Margin %</th>
                  {canEditOverheads && <th className="px-4 py-3 text-right font-medium no-print">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(sheets || []).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">{c.run_number}</td>
                    <td className="px-4 py-3 text-slate-700">{c.finished_product_name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(c.raw_material_cost).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(c.packaging_cost).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(c.labour_cost).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(c.utility_cost).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">₹{Number(c.total_production_cost).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(c.good_output_qty).toFixed(0)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-amber-800">₹{Number(c.cost_per_good_packet).toFixed(4)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">{c.estimated_gross_margin_pct}%</td>
                    {canEditOverheads && (
                      <td className="px-4 py-3 text-right no-print">
                        <button
                          type="button"
                          onClick={() => {
                            setLabour(c.labour_cost);
                            setUtility(c.utility_cost);
                            setEditingSheet(c);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          <span>Overheads</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 no-print" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Allocate Run Overheads ({editingSheet.run_number})</h3>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Direct Labour Expense (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={labour}
                  onChange={(e) => setLabour(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gas & Electricity Expense (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={utility}
                  onChange={(e) => setUtility(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button type="button" onClick={() => setEditingSheet(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-md bg-white">
                Cancel
              </button>
              <button
                type="button"
                disabled={updateOverheads.isPending}
                onClick={() => updateOverheads.mutate()}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md"
              >
                Recalculate Cost/Packet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
