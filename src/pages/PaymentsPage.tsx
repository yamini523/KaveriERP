import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Printer } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import { formatPaymentMode } from '../utils/formatters';
import type { CustomerAgeingRow, PaginatedResponse, PaymentReceipt, TaxInvoice } from '../types/erp';

export function PaymentsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [showForm, setShowForm] = useState(false);
  const [invoiceId, setInvoiceId] = useState<number>(0);
  const [amount, setAmount] = useState('4000');
  const [mode, setMode] = useState('NEFT');
  const [referenceNo, setReferenceNo] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const { data: receipts, isLoading } = useQuery({
    queryKey: ['payment-receipts'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<PaymentReceipt>>('/payments/receipts/?page_size=50')).data.results,
  });

  const { data: ageing } = useQuery({
    queryKey: ['receivables-ageing'],
    queryFn: async () => (await apiClient.get<{ results: CustomerAgeingRow[] }>('/payments/receipts/ageing/')).data.results,
  });

  const { data: openInvoices } = useQuery({
    queryKey: ['open-invoices'],
    queryFn: async () => {
      const list = (await apiClient.get<PaginatedResponse<TaxInvoice>>('/invoicing/invoices/?page_size=100')).data.results;
      return list.filter((i) => i.status !== 'CANCELLED' && Number(i.outstanding_amount) > 0);
    },
  });

  const recordMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/payments/receipts/', {
          invoice: invoiceId || openInvoices?.[0]?.id,
          payment_date: new Date().toISOString().slice(0, 10),
          amount: Number(amount),
          payment_mode: mode,
          reference_no: referenceNo,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payment-receipts'] });
      qc.invalidateQueries({ queryKey: ['receivables-ageing'] });
      qc.invalidateQueries({ queryKey: ['open-invoices'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setShowForm(false);
      setErrMsg('');
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  return (
    <div className="space-y-6 print-landscape">
      <PrintLetterhead title="Customer Receivables Ageing & Collections Report" subtitle="Invoices, Payments & Outstanding Buckets" />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Collections & Customer Ageing</h2>
          <p className="text-sm text-slate-500">Record partial or full invoice payments and monitor customer-wise receivables ageing</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowForm((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Record Payment</span>
            </button>
          )}
        </div>
      </div>

      {errMsg && (
        <div className="no-print">
          <ErrorBanner message={errMsg} />
        </div>
      )}

      {showForm && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 no-print">
          <h3 className="text-sm font-semibold text-slate-900">Record Customer Payment</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Open Invoice</label>
              <select
                value={invoiceId || openInvoices?.[0]?.id || ''}
                onChange={(e) => setInvoiceId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              >
                {(openInvoices || []).map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoice_number} · {inv.customer_name} (Bal: ₹{Number(inv.outstanding_amount).toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount Received (INR)</label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mode</label>
              <select value={mode} onChange={(e) => setMode(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                <option value="NEFT">NEFT</option>
                <option value="UPI">UPI</option>
                <option value="RTGS">RTGS</option>
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bank / UTR Reference</label>
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="UTR / Ref No"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
              Cancel
            </button>
            <button
              type="button"
              disabled={recordMutation.isPending || (openInvoices || []).length === 0}
              onClick={() => recordMutation.mutate()}
              className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md disabled:opacity-60"
            >
              Post Payment Receipt
            </button>
          </div>
        </div>
      )}

      {/* Receivables Ageing */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet print-avoid-break">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Customer-Wise Receivables & Ageing</h3>
        </div>
        {(ageing || []).length === 0 ? (
          <EmptyState title="No outstanding receivables" description="All posted invoices are settled." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Customer</th>
                  <th className="px-4 py-3 text-right font-medium">Invoiced</th>
                  <th className="px-4 py-3 text-right font-medium">Paid</th>
                  <th className="px-4 py-3 text-right font-medium">Outstanding</th>
                  <th className="px-4 py-3 text-right font-medium">0–30 Days</th>
                  <th className="px-4 py-3 text-right font-medium">31–60 Days</th>
                  <th className="px-4 py-3 text-right font-medium">61–90 Days</th>
                  <th className="px-4 py-3 text-right font-medium">90+ Days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(ageing || []).map((row) => (
                  <tr key={row.customer_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {row.customer_name} <span className="text-xs text-slate-500">· {row.state}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(row.total_invoiced).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">₹{Number(row.total_paid).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-amber-800">₹{Number(row.total_outstanding).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(row.bucket_0_30).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(row.bucket_31_60).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(row.bucket_61_90).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(row.bucket_90_plus).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Receipts */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Payment Receipts Ledger</h3>
        </div>
        {isLoading ? (
          <TableLoadingState />
        ) : (receipts || []).length === 0 ? (
          <EmptyState title="No payments recorded" description="Record customer collections against posted GST invoices." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Receipt No</th>
                  <th className="px-4 py-3 text-left font-medium">Date</th>
                  <th className="px-4 py-3 text-left font-medium">Customer</th>
                  <th className="px-4 py-3 text-left font-medium">Invoice</th>
                  <th className="px-4 py-3 text-left font-medium">Mode / Ref</th>
                  <th className="px-4 py-3 text-right font-medium">Amount (INR)</th>
                  <th className="px-4 py-3 text-right font-medium">Remaining Invoice Bal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(receipts || []).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{r.receipt_number}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.payment_date}</td>
                    <td className="px-4 py-3 text-slate-800">{r.customer_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{r.invoice_number}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatPaymentMode(r.payment_mode)} {r.reference_no ? `· ${r.reference_no}` : ''}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">₹{Number(r.amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(r.invoice_outstanding).toFixed(2)}</td>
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
