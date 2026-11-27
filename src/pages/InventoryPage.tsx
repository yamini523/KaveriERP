import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Printer, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import { formatItemType, formatMovementType } from '../utils/formatters';
import type { PaginatedResponse, StockBalance, StockLedgerEntry } from '../types/erp';

type StockFilter = 'ALL' | 'RAW_MATERIAL' | 'PACKAGING' | 'FINISHED_GOOD';

export function InventoryPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const canAdjust = user?.role === 'ADMIN';

  const [filter, setFilter] = useState<StockFilter>('ALL');
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjProductId, setAdjProductId] = useState<number>(0);
  const [adjDelta, setAdjDelta] = useState('0');
  const [adjReason, setAdjReason] = useState('');
  const [allowNeg, setAllowNeg] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const { data: balances, isLoading: loadingBal, isError: errBal, error: balError } = useQuery({
    queryKey: ['stock-balances'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<StockBalance>>('/inventory/balances/?page_size=100')).data.results,
  });

  const { data: ledger, isLoading: loadingLed } = useQuery({
    queryKey: ['stock-ledger'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<StockLedgerEntry>>('/inventory/ledger/?page_size=100')).data.results,
  });

  const adjustMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/inventory/balances/adjust/', {
          product_id: adjProductId || balances?.[0]?.product,
          quantity_delta: Number(adjDelta),
          reason: adjReason,
          allow_negative: allowNeg,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stock-balances'] });
      qc.invalidateQueries({ queryKey: ['stock-ledger'] });
      setShowAdjust(false);
      setErrMsg('');
      setMsg('Controlled stock adjustment recorded in immutable ledger.');
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const handleReconcile = async (balId: number) => {
    try {
      const { data } = await apiClient.get(`/inventory/balances/${balId}/reconcile/`);
      setMsg(`${data.product_name}: Balance=${data.balance_table_qty}, Ledger Sum=${data.ledger_sum_qty} (${data.is_reconciled ? 'Reconciled' : 'Mismatch'})`);
    } catch (err) {
      setErrMsg(extractApiError(err));
    }
  };

  const filteredBalances = (balances || []).filter((b) => (filter === 'ALL' ? true : b.item_type === filter));
  const lowStockItems = (balances || []).filter(
    (b) => Number(b.reorder_level) > 0 && Number(b.quantity_on_hand) <= Number(b.reorder_level)
  );

  return (
    <div className="space-y-6 print-landscape">
      <PrintLetterhead title="Inventory Valuation & Stock Movement Ledger" subtitle="Weighted-Average Material, Packaging & Finished Goods Balances" />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Inventory Balances & Immutable Ledger</h2>
          <p className="text-sm text-slate-500">Separate stock balances for raw materials, packaging, and finished goods with weighted-average valuation</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Stock Report</span>
          </button>
          {canAdjust && (
            <button
              type="button"
              onClick={() => setShowAdjust((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Controlled Adjustment</span>
            </button>
          )}
        </div>
      </div>

      {msg && <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 no-print">{msg}</div>}
      {errMsg && <div className="no-print"><ErrorBanner message={errMsg} /></div>}
      {errBal && <div className="no-print"><ErrorBanner message={extractApiError(balError)} /></div>}
      {lowStockItems.length > 0 && (
        <div className="p-3.5 rounded-md bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5 no-print">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Low-Stock Reorder Alert ({lowStockItems.length} item{lowStockItems.length > 1 ? 's' : ''}):</span>{' '}
            {lowStockItems.map((i) => `${i.product_name} (${Number(i.quantity_on_hand).toFixed(2)} / min ${Number(i.reorder_level).toFixed(2)} ${i.uom_code})`).join(', ')}
          </div>
        </div>
      )}

      {showAdjust && canAdjust && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 no-print">
          <h3 className="text-sm font-semibold text-slate-900">Post Controlled Stock Adjustment</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Material / Product</label>
              <select
                value={adjProductId || balances?.[0]?.product || ''}
                onChange={(e) => setAdjProductId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              >
                {(balances || []).map((b) => (
                  <option key={b.product} value={b.product}>
                    {b.product_name} (Cur: {b.quantity_on_hand} {b.uom_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity Delta (+/-)</label>
              <input
                type="number"
                step="0.001"
                value={adjDelta}
                onChange={(e) => setAdjDelta(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Audit Reason</label>
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Physical stock count variance"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={allowNeg} onChange={(e) => setAllowNeg(e.target.checked)} />
              <span>Explicitly allow negative stock balance (controlled write-off)</span>
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowAdjust(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                Cancel
              </button>
              <button
                type="button"
                disabled={adjustMutation.isPending || !adjReason.trim()}
                onClick={() => adjustMutation.mutate()}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md disabled:opacity-60"
              >
                Post Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Segmented Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg w-fit no-print">
        {(
          [
            ['ALL', 'All Inventory'],
            ['RAW_MATERIAL', 'Raw Materials'],
            ['PACKAGING', 'Packaging'],
            ['FINISHED_GOOD', 'Finished Goods'],
          ] as Array<[StockFilter, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Balances Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet print-avoid-break">
        {loadingBal ? (
          <TableLoadingState />
        ) : filteredBalances.length === 0 ? (
          <EmptyState title="No stock balances" description="Seed benchmark stock or receive a purchase order." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">SKU</th>
                  <th className="px-4 py-3 text-left font-medium">Item</th>
                  <th className="px-4 py-3 text-left font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">On Hand</th>
                  <th className="px-4 py-3 text-left font-medium">UOM</th>
                  <th className="px-4 py-3 text-right font-medium">Weighted Avg Rate</th>
                  <th className="px-4 py-3 text-right font-medium">Total Valuation</th>
                  <th className="px-4 py-3 text-right font-medium no-print">Verify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBalances.map((b) => {
                  const isLowStock = Number(b.reorder_level) > 0 && Number(b.quantity_on_hand) <= Number(b.reorder_level);
                  return (
                    <tr key={b.id} className={isLowStock ? 'bg-amber-50/50 hover:bg-amber-50' : 'hover:bg-slate-50'}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{b.product_sku}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div>{b.product_name}</div>
                        {isLowStock && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 mt-0.5">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Low Stock (Reorder ≤ {Number(b.reorder_level).toFixed(2)} {b.uom_code})</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{formatItemType(b.item_type)}</td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${isLowStock ? 'text-amber-900' : 'text-slate-900'}`}>
                        {Number(b.quantity_on_hand).toFixed(3)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{b.uom_code}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(b.weighted_avg_cost).toFixed(4)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">₹{Number(b.total_value).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right no-print">
                        <button
                          type="button"
                          onClick={() => handleReconcile(b.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Reconcile</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Immutable Stock Ledger */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Immutable Stock Movement Ledger</h3>
          <span className="text-xs text-slate-500">Every receipt, issue, production, wastage, and dispatch</span>
        </div>
        {loadingLed ? (
          <TableLoadingState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Timestamp</th>
                  <th className="px-4 py-3 text-left font-medium">Item</th>
                  <th className="px-4 py-3 text-left font-medium">Movement</th>
                  <th className="px-4 py-3 text-right font-medium">Delta</th>
                  <th className="px-4 py-3 text-right font-medium">Unit Cost</th>
                  <th className="px-4 py-3 text-right font-medium">Balance After</th>
                  <th className="px-4 py-3 text-left font-medium">Source Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(ledger || []).map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td className="px-4 py-2.5 text-slate-900 font-medium">{l.product_name}</td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-700">{formatMovementType(l.movement_type)}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-medium ${
                        Number(l.quantity_delta) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {Number(l.quantity_delta) > 0 ? '+' : ''}
                      {Number(l.quantity_delta).toFixed(3)} {l.uom_code}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">₹{Number(l.unit_cost).toFixed(4)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">{Number(l.balance_after).toFixed(3)}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      <span className="font-mono text-slate-800">{l.reference_number}</span>
                      {l.notes ? ` · ${l.notes}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
