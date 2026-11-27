import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileX2, Mail, MessageCircle, Printer, X } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import { StatusBadge } from '../components/StatusBadge';
import { formatStatus } from '../utils/formatters';
import type { PaginatedResponse, TaxInvoice } from '../types/erp';

export function InvoicingPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [printPreviewInv, setPrintPreviewInv] = useState<TaxInvoice | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TaxInvoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const { data: invoices, isLoading, isError, error } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<TaxInvoice>>('/invoicing/invoices/?page_size=50')).data.results,
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!cancelTarget) return;
      return (await apiClient.post(`/invoicing/invoices/${cancelTarget.id}/cancel/`, { reason: cancelReason })).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setCancelTarget(null);
      setCancelReason('');
      setErrMsg('');
    },
    onError: (err) => {
      setErrMsg(extractApiError(err));
      setCancelTarget(null);
    },
  });

  const downloadPdf = async (inv: TaxInvoice) => {
    try {
      const resp = await apiClient.get(`/invoicing/invoices/${inv.id}/pdf/`, { responseType: 'blob' });
      const blob = new Blob([resp.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoice_number.replace(/\//g, '-')}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrMsg(extractApiError(err, 'Failed to download PDF invoice.'));
    }
  };

  return (
    <div className="space-y-6">
      {/* When individual invoice modal is open, hide register from paper output so ONLY that Tax Invoice prints */}
      <div className={printPreviewInv ? 'no-print space-y-6' : 'space-y-6 print-landscape'}>
        <PrintLetterhead title="GST Tax Invoices Register" subtitle="Posted & Credit-Note Adjusted Invoices" />

        <div className="flex flex-wrap items-center justify-between gap-4 no-print">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">GST Tax Invoices & Credit Notes</h2>
            <p className="text-sm text-slate-500">Financial-year invoice numbering, Tamil Nadu CGST+SGST vs Interstate IGST, PDF download, and immutable credit-note cancellation</p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Register</span>
          </button>
        </div>

        {errMsg && (
          <div className="no-print">
            <ErrorBanner message={errMsg} />
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
          {isLoading ? (
            <TableLoadingState />
          ) : isError ? (
            <div className="p-4">
              <ErrorBanner message={extractApiError(error)} />
            </div>
          ) : (invoices || []).length === 0 ? (
            <EmptyState title="No GST invoices generated" description="Approve a sales order and generate its GST invoice from Sales Orders." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Invoice No</th>
                    <th className="px-4 py-3 text-left font-medium">Customer & POS</th>
                    <th className="px-4 py-3 text-right font-medium">Taxable</th>
                    <th className="px-4 py-3 text-right font-medium">CGST</th>
                    <th className="px-4 py-3 text-right font-medium">SGST</th>
                    <th className="px-4 py-3 text-right font-medium">IGST</th>
                    <th className="px-4 py-3 text-right font-medium">Grand Total</th>
                    <th className="px-4 py-3 text-right font-medium">Outstanding</th>
                    <th className="px-4 py-3 text-left font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(invoices || []).map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-900">{inv.invoice_number}</div>
                        <div className="text-xs text-slate-500">{inv.invoice_date} · {inv.order_number}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{inv.customer_name}</div>
                        <div className="text-xs text-slate-500">{inv.place_of_supply} · {inv.supply_type === 'INTRA_STATE' ? 'Intra-State' : 'Inter-State'}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(inv.taxable_amount).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(inv.cgst_amount).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(inv.sgst_amount).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(inv.igst_amount).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">₹{Number(inv.grand_total).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-amber-800">₹{Number(inv.outstanding_amount).toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => setPrintPreviewInv(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadPdf(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {isAdmin && inv.status === 'POSTED' && Number(inv.paid_amount) === 0 && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-300 hover:bg-rose-50 rounded"
                          >
                            <FileX2 className="w-3.5 h-3.5" />
                            <span>Credit Note</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated A4 Print-Ready GST Tax Invoice Modal */}
      {printPreviewInv && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 print:static print:bg-white print:p-0 print:block"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl bg-white rounded-lg border border-slate-200 shadow-xl overflow-hidden print-sheet print:max-w-none">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 no-print">
              <span className="text-sm font-semibold text-slate-900">
                Print Preview — {printPreviewInv.invoice_number}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Tax Invoice ${printPreviewInv.invoice_number} (${printPreviewInv.invoice_date}) for ${printPreviewInv.customer_name}. Taxable: INR ${Number(printPreviewInv.taxable_amount).toFixed(2)}, Grand Total: INR ${Number(printPreviewInv.grand_total).toFixed(2)}, Outstanding: INR ${Number(printPreviewInv.outstanding_amount).toFixed(2)} — Kaveri Traditional Foods Pvt. Ltd.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent(`GST Tax Invoice ${printPreviewInv.invoice_number} — Kaveri Traditional Foods`)}&body=${encodeURIComponent(
                    `Dear ${printPreviewInv.customer_name},\n\nPlease find your GST Tax Invoice summary:\nInvoice No: ${printPreviewInv.invoice_number}\nDate: ${printPreviewInv.invoice_date}\nTaxable Value: INR ${Number(printPreviewInv.taxable_amount).toFixed(2)}\nTotal GST: INR ${Number(printPreviewInv.total_gst).toFixed(2)}\nGrand Total: INR ${Number(printPreviewInv.grand_total).toFixed(2)}\nOutstanding Balance: INR ${Number(printPreviewInv.outstanding_amount).toFixed(2)}\n\nRegards,\nKaveri Traditional Foods Pvt. Ltd.`
                  )}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email</span>
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Tax Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewInv(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md"
                  aria-label="Close print preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 lg:p-8 space-y-6 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">
              {/* Seller Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-slate-800">
                <div>
                  <div className="font-display text-xl font-bold text-slate-900">
                    Kaveri Traditional Foods Pvt. Ltd.
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Plot 14, SIDCO Food Processing Park, Thanjavur, Tamil Nadu - 613006
                  </div>
                  <div className="text-xs font-mono text-slate-800 mt-1">
                    GSTIN: 33AABCK4821M1Z5 · State: Tamil Nadu (33)
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Tax Invoice</div>
                  <div className="font-mono text-base font-bold text-slate-900 mt-0.5">
                    {printPreviewInv.invoice_number}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    FY: <span className="font-mono">{printPreviewInv.financial_year}</span> · Date:{' '}
                    <span className="font-mono">{printPreviewInv.invoice_date}</span>
                  </div>
                </div>
              </div>

              {/* Buyer & Supply Details */}
              <div className="grid grid-cols-2 gap-4 text-xs border border-slate-300 rounded p-3.5 print-avoid-break">
                <div>
                  <div className="font-semibold text-slate-500 mb-1">Bill To</div>
                  <div className="text-sm font-bold text-slate-900">{printPreviewInv.customer_name}</div>
                  <div className="text-slate-700 mt-0.5">Place of Supply: {printPreviewInv.place_of_supply}</div>
                  <div className="font-mono text-slate-700 mt-0.5">
                    GSTIN: {printPreviewInv.customer_gstin || 'Unregistered'}
                  </div>
                </div>
                <div className="text-right space-y-1">
                  <div>
                    <span className="text-slate-500">Sales Order Ref: </span>
                    <span className="font-mono font-medium text-slate-900">{printPreviewInv.order_number}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Supply Type: </span>
                    <span className="font-medium text-slate-900">
                      {printPreviewInv.supply_type === 'INTRA_STATE' ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Invoice Status: </span>
                    <span className="font-medium text-slate-900">{formatStatus(printPreviewInv.status)}</span>
                  </div>
                </div>
              </div>

              {/* Line Items */}
              <table className="w-full text-xs border border-slate-300">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-300">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">#</th>
                    <th className="px-3 py-2 text-left font-semibold">Item Description</th>
                    <th className="px-3 py-2 text-right font-semibold">Qty</th>
                    <th className="px-3 py-2 text-left font-semibold">UOM</th>
                    <th className="px-3 py-2 text-right font-semibold">Rate (INR)</th>
                    <th className="px-3 py-2 text-right font-semibold">Taxable</th>
                    <th className="px-3 py-2 text-right font-semibold">GST %</th>
                    <th className="px-3 py-2 text-right font-semibold">Total (INR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {printPreviewInv.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2 font-mono">{idx + 1}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {item.product_name} <span className="font-mono text-[10px] text-slate-500">({item.product_sku})</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{Number(item.quantity).toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{item.uom_code}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{Number(item.unit_price).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{Number(item.taxable_amount).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{Number(item.gst_rate_pct).toFixed(2)}%</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">{Number(item.line_total).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals & Signatory */}
              <div className="flex flex-wrap justify-between items-end gap-6 pt-2 print-avoid-break">
                <div className="text-xs text-slate-600 space-y-6">
                  <div>
                    <div className="font-semibold text-slate-800">Declaration</div>
                    <p className="max-w-xs mt-1">
                      Certified that particulars given above are true and correct under GST provisions. Subject to Thanjavur jurisdiction.
                    </p>
                  </div>
                  <div className="pt-4">
                    <div className="w-48 border-t border-slate-400 pt-1 font-medium text-slate-800">
                      For Kaveri Traditional Foods Pvt. Ltd.
                    </div>
                  </div>
                </div>

                <div className="w-72 border border-slate-300 rounded overflow-hidden text-xs">
                  <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                    <span className="text-slate-600">Taxable Value</span>
                    <span className="font-mono tabular-nums">₹{Number(printPreviewInv.taxable_amount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                    <span className="text-slate-600">CGST</span>
                    <span className="font-mono tabular-nums">₹{Number(printPreviewInv.cgst_amount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                    <span className="text-slate-600">SGST</span>
                    <span className="font-mono tabular-nums">₹{Number(printPreviewInv.sgst_amount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                    <span className="text-slate-600">IGST</span>
                    <span className="font-mono tabular-nums">₹{Number(printPreviewInv.igst_amount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-2.5 bg-slate-100 font-bold text-slate-900 border-b border-slate-300">
                    <span>Grand Total</span>
                    <span className="font-mono tabular-nums">₹{Number(printPreviewInv.grand_total).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                    <span className="text-slate-600">Paid Amount</span>
                    <span className="font-mono tabular-nums text-emerald-700">₹{Number(printPreviewInv.paid_amount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-2 font-semibold">
                    <span className="text-slate-800">Outstanding Balance</span>
                    <span className="font-mono tabular-nums text-amber-800">₹{Number(printPreviewInv.outstanding_amount).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 no-print" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Issue Credit Note & Cancel {cancelTarget.invoice_number}</h3>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                Posted invoices are never deleted. Issuing a Credit Note reverses ₹{Number(cancelTarget.grand_total).toFixed(2)} cleanly for GST audit compliance.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cancellation Reason</label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Order cancelled before dispatch / billing correction"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button type="button" onClick={() => setCancelTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-md bg-white">
                Close
              </button>
              <button
                type="button"
                disabled={!cancelReason.trim() || cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
                className="px-4 py-2 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-md disabled:opacity-60"
              >
                Issue Credit Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
