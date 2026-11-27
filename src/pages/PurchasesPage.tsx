import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageCheck, Plus } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { StatusBadge } from '../components/StatusBadge';
import type { PaginatedResponse, Product, PurchaseOrder, Supplier } from '../types/erp';

export function PurchasesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const canOperate = user?.role === 'ADMIN' || user?.role === 'PRODUCTION_SUPERVISOR';

  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState<number>(0);
  const [productId, setProductId] = useState<number>(0);
  const [quantity, setQuantity] = useState('60');
  const [unitPrice, setUnitPrice] = useState('45');
  const [receiveNow, setReceiveNow] = useState(true);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmReceivePo, setConfirmReceivePo] = useState<PurchaseOrder | null>(null);

  const { data: pos, isLoading, isError, error } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<PurchaseOrder>>('/purchases/orders/?page_size=50')).data.results,
  });

  const { data: suppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<Supplier>>('/suppliers/?page_size=100')).data.results,
  });

  const { data: materials } = useQuery({
    queryKey: ['purchasable-materials'],
    queryFn: async () => {
      const list = (await apiClient.get<PaginatedResponse<Product>>('/products/?page_size=100')).data.results;
      return list.filter((p) => p.item_type !== 'FINISHED_GOOD');
    },
  });

  const createPo = useMutation({
    mutationFn: async () => {
      const effSupplier = supplierId || suppliers?.[0]?.id;
      const effProduct = productId || materials?.[0]?.id;
      return (
        await apiClient.post('/purchases/orders/', {
          supplier: effSupplier,
          order_date: new Date().toISOString().slice(0, 10),
          receive_immediately: receiveNow,
          notes,
          items: [
            {
              product: effProduct,
              quantity_ordered: Number(quantity),
              unit_price: Number(unitPrice),
            },
          ],
        })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
      qc.invalidateQueries({ queryKey: ['stock-balances'] });
      qc.invalidateQueries({ queryKey: ['stock-ledger'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      setShowForm(false);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(extractApiError(err)),
  });

  const receivePo = useMutation({
    mutationFn: async (poId: number) => (await apiClient.post(`/purchases/orders/${poId}/receive/`, {})).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
      qc.invalidateQueries({ queryKey: ['stock-balances'] });
      qc.invalidateQueries({ queryKey: ['stock-ledger'] });
      setConfirmReceivePo(null);
    },
    onError: (err) => {
      setErrorMsg(extractApiError(err));
      setConfirmReceivePo(null);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Supplier Purchases & Receipts</h2>
          <p className="text-sm text-slate-500">Purchase orders automatically increase raw-material/packaging inventory and recalculate weighted-average cost</p>
        </div>
        {canOperate && (
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Purchase Order</span>
          </button>
        )}
      </div>

      {errorMsg && <ErrorBanner message={errorMsg} />}

      {showForm && canOperate && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Create Supplier Purchase Order</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
              <select
                value={supplierId || suppliers?.[0]?.id || ''}
                onChange={(e) => setSupplierId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              >
                {(suppliers || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.state})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Raw / Packaging Material</label>
              <select
                value={productId || materials?.[0]?.id || ''}
                onChange={(e) => setProductId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              >
                {(materials || []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.uom_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
              <input
                type="number"
                step="0.001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Price (INR)</label>
              <input
                type="number"
                step="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={receiveNow} onChange={(e) => setReceiveNow(e.target.checked)} className="rounded" />
              <span>Post Goods Receipt Immediately (update stock & weighted-average cost)</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                Cancel
              </button>
              <button
                type="button"
                disabled={createPo.isPending}
                onClick={() => createPo.mutate()}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md disabled:opacity-60"
              >
                {createPo.isPending ? 'Saving...' : 'Create PO'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {isLoading ? (
          <TableLoadingState />
        ) : isError ? (
          <div className="p-4">
            <ErrorBanner message={extractApiError(error)} />
          </div>
        ) : (pos || []).length === 0 ? (
          <EmptyState title="No purchase orders recorded" description="Create a purchase order to receive raw materials or packaging." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">PO Number</th>
                  <th className="px-4 py-3 text-left font-medium">Date</th>
                  <th className="px-4 py-3 text-left font-medium">Supplier</th>
                  <th className="px-4 py-3 text-left font-medium">Items</th>
                  <th className="px-4 py-3 text-right font-medium">Total (INR)</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(pos || []).map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">{po.po_number}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{po.order_date}</td>
                    <td className="px-4 py-3 text-slate-700">{po.supplier_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {po.items.map((it) => `${it.product_name}: ${Number(it.quantity_ordered)} ${it.uom_code} @ ₹${Number(it.unit_price).toFixed(2)}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">₹{Number(po.total_amount).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={po.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {po.status === 'DRAFT' && canOperate ? (
                        <button
                          type="button"
                          onClick={() => setConfirmReceivePo(po)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Receive Goods</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Posted</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmReceivePo)}
        title="Confirm Goods Receipt"
        message={`Receive all items on ${confirmReceivePo?.po_number} into stock and recalculate weighted-average material cost? This creates immutable stock ledger entries.`}
        confirmLabel="Post Receipt"
        isSubmitting={receivePo.isPending}
        onConfirm={() => confirmReceivePo && receivePo.mutate(confirmReceivePo.id)}
        onCancel={() => setConfirmReceivePo(null)}
      />
    </div>
  );
}
