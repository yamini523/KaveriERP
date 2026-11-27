import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { AlertTriangle, Check, CloudOff, Edit3, FileText, Plus, RefreshCw, Trash2, Truck, Wifi, X } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { StatusBadge } from '../components/StatusBadge';
import { formatCustomerType } from '../utils/formatters';
import type { Customer, PaginatedResponse, PriceListEntry, Product, SalesOrder, UnitOfMeasure } from '../types/erp';

const OFFLINE_QUEUE_KEY = 'kaveri_offline_sales_orders_v1';

interface OfflineOrderDraft {
  localId: string;
  customer: number;
  customerName: string;
  order_date: string;
  notes: string;
  items: Array<{ product: number; productName: string; quantity: number; uom?: number }>;
  queuedAt: string;
}

function readOfflineQueue(): OfflineOrderDraft[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineOrderDraft[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: OfflineOrderDraft[]) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function SalesOrdersPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';
  const canCreate = user?.role === 'ADMIN' || user?.role === 'SALESMAN';

  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [offlineQueue, setOfflineQueue] = useState<OfflineOrderDraft[]>(() => readOfflineQueue());
  const [syncingOffline, setSyncingOffline] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [customerId, setCustomerId] = useState<number>(0);
  const [lineItems, setLineItems] = useState<Array<{ productId: number; qty: string; unitMode: 'base' | 'carton' }>>([
    { productId: 0, qty: '150', unitMode: 'base' },
  ]);
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Admin Verify/Edit Submitted Order Modal
  const [editingOrder, setEditingOrder] = useState<SalesOrder | null>(null);
  const [editLines, setEditLines] = useState<Array<{ id: number; product_name: string; uom_code: string; quantity: string; unit_price: string }>>([]);
  const [editNotes, setEditNotes] = useState('');

  const [confirmAction, setConfirmAction] = useState<{
    type: 'approve' | 'invoice' | 'dispatch' | 'reject';
    order: SalesOrder;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('Insufficient stock or pricing mismatch');

  const { data: orders, isLoading, isError, error } = useQuery({
    queryKey: ['sales-orders'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<SalesOrder>>('/sales/orders/?page_size=50')).data.results,
  });

  const { data: customers } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<Customer>>('/customers/?page_size=100')).data.results,
  });

  const { data: fgProducts } = useQuery({
    queryKey: ['fg-products'],
    queryFn: async () => {
      const list = (await apiClient.get<PaginatedResponse<Product>>('/products/?page_size=100')).data.results;
      return list.filter((p) => p.item_type === 'FINISHED_GOOD');
    },
  });

  const { data: priceLists } = useQuery({
    queryKey: ['price-lists'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<PriceListEntry>>('/products/price-lists/?page_size=200')).data.results,
  });

  const { data: uoms } = useQuery({
    queryKey: ['uoms'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<UnitOfMeasure>>('/products/uoms/?page_size=50')).data.results,
  });

  const cartonUom = (uoms || []).find((u) => u.code === 'carton');

  const effCustomer = (customers || []).find((c) => c.id === (customerId || customers?.[0]?.id));

  const resolveLocalPrice = (prod: Product | undefined) => {
    if (!prod) return 0;
    const tier = effCustomer?.customer_type || 'ALL';
    const matching = (priceLists || []).filter(
      (pl) => pl.product === prod.id && pl.is_active && (pl.customer_type === tier || pl.customer_type === 'ALL')
    );
    const tierSpecific = matching.find((m) => m.customer_type === tier);
    const anyMatch = tierSpecific || matching[0];
    return Number(anyMatch ? anyMatch.unit_price : prod.selling_price || 0);
  };

  const syncOfflineQueue = useCallback(async () => {
    const queued = readOfflineQueue();
    if (queued.length === 0 || syncingOffline) return;
    setSyncingOffline(true);
    const remaining: OfflineOrderDraft[] = [];
    let syncedCount = 0;
    for (const draft of queued) {
      try {
        await apiClient.post('/sales/orders/', {
          customer: draft.customer,
          order_date: draft.order_date,
          notes: draft.notes,
          items: draft.items.map((it) => (it.uom ? { product: it.product, quantity: it.quantity, uom: it.uom } : { product: it.product, quantity: it.quantity })),
        });
        syncedCount += 1;
      } catch (err) {
        if (axios.isAxiosError(err) && !err.response) {
          remaining.push(draft);
        } else {
          remaining.push(draft);
          setErrMsg(`Could not sync offline order for ${draft.customerName}: ${extractApiError(err)}`);
        }
      }
    }
    writeOfflineQueue(remaining);
    setOfflineQueue(remaining);
    setSyncingOffline(false);
    if (syncedCount > 0) {
      qc.invalidateQueries({ queryKey: ['sales-orders'] });
      setStatusMsg(`Synced ${syncedCount} offline sales order(s) to factory server.`);
    }
  }, [qc, syncingOffline]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void syncOfflineQueue();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncOfflineQueue]);

  const queueOfflineOrder = (payload: {
    customer: number;
    customerName: string;
    order_date: string;
    notes: string;
    items: Array<{ product: number; productName: string; quantity: number; uom?: number }>;
  }) => {
    const next: OfflineOrderDraft[] = [
      ...readOfflineQueue(),
      {
        localId: `OFF-${Date.now()}`,
        ...payload,
        queuedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      },
    ];
    writeOfflineQueue(next);
    setOfflineQueue(next);
    setShowCreate(false);
    setStatusMsg(`Network offline — order for ${payload.customerName} saved locally and queued for auto-sync.`);
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!effCustomer) throw new Error('Select a customer first.');
      const resolvedItems = lineItems
        .map((row) => {
          const prod = (fgProducts || []).find((p) => p.id === (row.productId || fgProducts?.[0]?.id));
          return {
            product: prod?.id || 0,
            productName: prod?.name || 'Product',
            quantity: Number(row.qty),
            uom: row.unitMode === 'carton' && cartonUom ? cartonUom.id : undefined,
          };
        })
        .filter((it) => it.product > 0 && it.quantity > 0);

      if (resolvedItems.length === 0) {
        throw new Error('Add at least one finished product with quantity > 0.');
      }

      const body = {
        customer: effCustomer.id,
        order_date: new Date().toISOString().slice(0, 10),
        notes,
        items: resolvedItems.map((it) => (it.uom ? { product: it.product, quantity: it.quantity, uom: it.uom } : { product: it.product, quantity: it.quantity })),
      };

      if (!isOnline) {
        queueOfflineOrder({
          customer: effCustomer.id,
          customerName: effCustomer.name,
          order_date: body.order_date,
          notes,
          items: resolvedItems,
        });
        return { offlineQueued: true };
      }

      try {
        return (await apiClient.post('/sales/orders/', body)).data;
      } catch (err) {
        if (axios.isAxiosError(err) && !err.response) {
          queueOfflineOrder({
            customer: effCustomer.id,
            customerName: effCustomer.name,
            order_date: body.order_date,
            notes,
            items: resolvedItems,
          });
          return { offlineQueued: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      setErrMsg('');
      if (!res?.offlineQueued) {
        qc.invalidateQueries({ queryKey: ['sales-orders'] });
        setShowCreate(false);
        setStatusMsg('Sales order submitted to factory admin.');
      }
      setNotes('');
      setLineItems([{ productId: 0, qty: '150', unitMode: 'base' }]);
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const editMutation = useMutation({
    mutationFn: async () => {
      if (!editingOrder) return;
      return (
        await apiClient.post(`/sales/orders/${editingOrder.id}/verify_edit/`, {
          notes: editNotes,
          items: editLines.map((l) => ({
            id: l.id,
            quantity: Number(l.quantity),
            unit_price: Number(l.unit_price),
          })),
        })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales-orders'] });
      setEditingOrder(null);
      setErrMsg('');
      setStatusMsg('Submitted order quantities & prices updated and logged to audit trail.');
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const actionMutation = useMutation({
    mutationFn: async () => {
      if (!confirmAction) return;
      const { type, order } = confirmAction;
      if (type === 'approve') return (await apiClient.post(`/sales/orders/${order.id}/approve/`)).data;
      if (type === 'reject') return (await apiClient.post(`/sales/orders/${order.id}/reject/`, { reason: rejectReason })).data;
      if (type === 'invoice') return (await apiClient.post('/invoicing/invoices/generate/', { sales_order_id: order.id })).data;
      if (type === 'dispatch') return (await apiClient.post(`/sales/orders/${order.id}/dispatch_order/`)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales-orders'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['stock-balances'] });
      qc.invalidateQueries({ queryKey: ['stock-ledger'] });
      setConfirmAction(null);
      setErrMsg('');
    },
    onError: (err) => {
      setErrMsg(extractApiError(err));
      setConfirmAction(null);
    },
  });

  const openEditModal = (order: SalesOrder) => {
    setEditLines(
      order.items.map((it) => ({
        id: it.id,
        product_name: it.product_name,
        uom_code: it.uom_code,
        quantity: String(Number(it.quantity)),
        unit_price: String(Number(it.unit_price)),
      }))
    );
    setEditNotes(order.notes || '');
    setErrMsg('');
    setEditingOrder(order);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Sales Orders & Stock Verification</h2>
          <p className="text-sm text-slate-500">
            Field salesmen submit multi-item orders at price-list rates (with offline capture); Admin edits, verifies FG stock, approves, invoices & dispatches
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border ${
              isOnline ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
            <span>{isOnline ? 'Online' : 'Offline Mode'}</span>
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setErrMsg('');
                setShowCreate((p) => !p);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create Sales Order</span>
            </button>
          )}
        </div>
      </div>

      {statusMsg && <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{statusMsg}</div>}
      {errMsg && <ErrorBanner message={errMsg} />}

      {/* Offline Order Sync Queue */}
      {offlineQueue.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-amber-900 space-y-1">
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <CloudOff className="w-4 h-4" />
              <span>{offlineQueue.length} Offline Order(s) Pending Server Sync</span>
            </div>
            <div>
              {offlineQueue.map((q) => `${q.customerName} (${q.items.length} item(s) @ ${q.queuedAt})`).join(' · ')}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isOnline || syncingOffline}
              onClick={() => void syncOfflineQueue()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
              <span>{syncingOffline ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          </div>
        </div>
      )}

      {showCreate && canCreate && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">New Sales Order (Multi-Product)</h3>
            <button
              type="button"
              onClick={() => setLineItems((prev) => [...prev, { productId: fgProducts?.[0]?.id || 0, qty: '50', unitMode: 'base' }])}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product Line</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
              <select
                value={effCustomer?.id || ''}
                onChange={(e) => setCustomerId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              >
                {(customers || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.state} · {formatCustomerType(c.customer_type)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Order Notes</label>
              <input
                type="text"
                placeholder="Delivery instructions or notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {lineItems.map((line, idx) => {
              const effProd = (fgProducts || []).find((p) => p.id === (line.productId || fgProducts?.[0]?.id));
              const unitRate = resolveLocalPrice(effProd);
              const gstRate = Number(effProd?.gst_rate_pct || 0);
              const multiplier = line.unitMode === 'carton' ? (effProd?.packets_per_carton || 20) : 1;
              const effectivePkts = (Number(line.qty) || 0) * multiplier;
              const lineTaxable = unitRate * effectivePkts;
              const lineTotal = lineTaxable * (1 + gstRate / 100);
              return (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-100">
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Finished Product #{idx + 1}</label>
                    <select
                      value={effProd?.id || ''}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, productId: val } : it)));
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    >
                      {(fgProducts || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Avail: {Number(p.stock_on_hand).toFixed(0)} {p.uom_code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
                    <input
                      type="number"
                      min="1"
                      value={line.qty}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, qty: val } : it)));
                      }}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                    <select
                      value={line.unitMode}
                      onChange={(e) => {
                        const mode = e.target.value as 'base' | 'carton';
                        setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, unitMode: mode } : it)));
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    >
                      <option value="base">{effProd?.uom_code || 'packet'}</option>
                      {cartonUom && <option value="carton">carton ({effProd?.packets_per_carton || 20} pkts)</option>}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Rate & Est. Total</label>
                    <div className="px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-700">
                      {effectivePkts} pkts × ₹{unitRate.toFixed(2)} + {gstRate}% = ₹{lineTotal.toFixed(2)}
                    </div>
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-md border border-slate-200"
                        aria-label="Remove line item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
              Cancel
            </button>
            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md"
            >
              {isOnline ? 'Submit Order' : 'Save Order Offline'}
            </button>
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
        ) : (orders || []).length === 0 ? (
          <EmptyState title="No sales orders found" description="Salesmen can submit customer orders here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Order No</th>
                  <th className="px-4 py-3 text-left font-medium">Customer & State</th>
                  <th className="px-4 py-3 text-left font-medium">Items</th>
                  <th className="px-4 py-3 text-right font-medium">Taxable</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 text-left font-medium">Stock Status</th>
                  <th className="px-4 py-3 text-left font-medium">Workflow</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(orders || []).map((o) => {
                  const hasShortage = !o.stock_check?.sufficient;
                  return (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-900">{o.order_number}</div>
                        <div className="text-xs text-slate-500">{o.order_date} · {o.salesman_name}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{o.customer_name}</div>
                        <div className="text-xs text-slate-500">{o.customer_state} · {formatCustomerType(o.customer_type)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {o.items.map((it) => `${it.product_name} × ${Number(it.quantity).toFixed(0)} @ ₹${Number(it.unit_price).toFixed(2)}`).join(', ')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(o.subtotal).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">₹{Number(o.grand_total).toFixed(2)}</td>
                      <td className="px-4 py-3 text-xs">
                        {o.status === 'SUBMITTED' || o.status === 'APPROVED' ? (
                          hasShortage ? (
                            <div className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Shortage: {Number(o.stock_check.shortages[0].shortage_qty).toFixed(0)} {o.stock_check.shortages[0].uom_code} (Avail: {Number(o.stock_check.shortages[0].available_qty).toFixed(0)})
                              </span>
                            </div>
                          ) : (
                            <span className="text-emerald-700 font-medium">Stock Available</span>
                          )
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={o.status} />
                        {o.invoice_number && <div className="text-[11px] font-mono text-slate-500 mt-1">{o.invoice_number}</div>}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {isAdmin && o.status === 'SUBMITTED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(o)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'approve', order: o })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'reject', order: o })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-300 hover:bg-rose-50 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        {isAdmin && o.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: 'invoice', order: o })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Generate Invoice</span>
                          </button>
                        )}
                        {isAdmin && o.status === 'INVOICED' && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: 'dispatch', order: o })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Dispatch Goods</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin Verify & Edit Quantities/Prices Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Verify & Edit Order {editingOrder.order_number}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Adjust quantities or unit prices for {editingOrder.customer_name} prior to approval. All edits are audit-logged.
              </p>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              {editLines.map((line, idx) => (
                <div key={line.id} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end border-b border-slate-100 pb-3">
                  <div className="sm:col-span-6">
                    <div className="text-xs font-medium text-slate-900">{line.product_name}</div>
                    <div className="text-[11px] text-slate-500">UOM: {line.uom_code}</div>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
                    <input
                      type="number"
                      step="0.001"
                      value={line.quantity}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEditLines((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: v } : it)));
                      }}
                      className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Unit Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={line.unit_price}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEditLines((prev) => prev.map((it, i) => (i === idx ? { ...it, unit_price: v } : it)));
                      }}
                      className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              ))}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Verification Notes</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button type="button" onClick={() => setEditingOrder(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-md bg-white">
                Cancel
              </button>
              <button
                type="button"
                disabled={editMutation.isPending}
                onClick={() => editMutation.mutate()}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md disabled:opacity-60"
              >
                {editMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'approve'
            ? 'Approve Sales Order'
            : confirmAction?.type === 'invoice'
              ? 'Generate GST Tax Invoice'
              : confirmAction?.type === 'dispatch'
                ? 'Dispatch Finished Goods'
                : 'Reject Sales Order'
        }
        message={
          confirmAction?.type === 'approve'
            ? `Verify finished-goods inventory and approve ${confirmAction.order.order_number} for ${confirmAction.order.customer_name}?`
            : confirmAction?.type === 'invoice'
              ? `Generate GST Tax Invoice for ${confirmAction?.order.order_number} (${confirmAction?.order.customer_state})?`
              : confirmAction?.type === 'dispatch'
                ? `Dispatch goods for ${confirmAction?.order.order_number} and deduct finished-goods stock from the ledger?`
                : `Reject order ${confirmAction?.order.order_number}? Reason: ${rejectReason}`
        }
        danger={confirmAction?.type === 'reject'}
        confirmLabel="Proceed"
        isSubmitting={actionMutation.isPending}
        onConfirm={() => actionMutation.mutate()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
