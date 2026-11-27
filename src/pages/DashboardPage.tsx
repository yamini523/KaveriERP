import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Printer } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import { StatusBadge } from '../components/StatusBadge';
import { formatCustomerType } from '../utils/formatters';

export function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard-summary', user?.id],
    queryFn: async () => (await apiClient.get('/dashboard/summary/')).data,
  });

  if (isLoading) return <TableLoadingState rows={6} />;
  if (isError) return <ErrorBanner message={extractApiError(error)} onRetry={() => refetch()} />;

  const kpis = data?.kpis || {};

  // Salesman Dashboard
  if (user?.role === 'SALESMAN') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Salesman Workspace</h2>
            <p className="text-sm text-slate-500">Order intake, price-list billing, and finished-goods availability</p>
          </div>
          <Link
            to="/sales"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
          >
            <span>Create Sales Order</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard label="My Total Orders" value={String(kpis.my_orders_count ?? 0)} />
          <KpiCard label="Awaiting Approval" value={String(kpis.submitted_orders ?? 0)} />
          <KpiCard label="Dispatched Orders" value={String(kpis.dispatched_orders ?? 0)} />
          <KpiCard label="Available FG Stock" value={`${Number(kpis.available_fg_packets ?? 0).toFixed(0)} pkts`} />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">My Recent Orders</h3>
            <Link to="/sales" className="text-xs font-medium text-amber-700 hover:underline">
              View All Orders
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Order No</th>
                  <th className="px-4 py-3 text-left font-medium">Customer</th>
                  <th className="px-4 py-3 text-left font-medium">Date</th>
                  <th className="px-4 py-3 text-right font-medium">Grand Total</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recent_orders || []).map((o: any) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">{o.order_number}</td>
                    <td className="px-4 py-3 text-slate-700">{o.customer__name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{o.order_date}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(o.grand_total).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">My Customer-Wise Sales</h3>
            <span className="text-xs text-slate-500">Total active order value: ₹{Number(kpis.my_sales_total ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Customer Code</th>
                  <th className="px-4 py-3 text-left font-medium">Customer Name</th>
                  <th className="px-4 py-3 text-left font-medium">Type & State</th>
                  <th className="px-4 py-3 text-right font-medium">Orders</th>
                  <th className="px-4 py-3 text-right font-medium">Total Sales (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.customer_sales || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                      No customer orders recorded yet.
                    </td>
                  </tr>
                ) : (
                  (data?.customer_sales || []).map((cs: any) => (
                    <tr key={cs.customer__code} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{cs.customer__code}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{cs.customer__name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{formatCustomerType(cs.customer__customer_type)} · {cs.customer__state}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{cs.order_count}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">₹{Number(cs.total_sales || 0).toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Production Supervisor Dashboard
  if (user?.role === 'PRODUCTION_SUPERVISOR') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Production Floor Dashboard</h2>
            <p className="text-sm text-slate-500">BOM execution, material variance monitoring, and batch yields</p>
          </div>
          <Link
            to="/production"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
          >
            <span>Open Production Runs</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard label="Posted Runs" value={String(kpis.posted_runs ?? 0)} />
          <KpiCard label="Variance Alerts (>3%)" value={String(kpis.variance_flagged_runs ?? 0)} highlight={Number(kpis.variance_flagged_runs) > 0} />
          <KpiCard label="RM & Pkg Stock Value" value={`₹${Number(kpis.rm_and_pkg_stock_value ?? 0).toLocaleString('en-IN')}`} />
          <KpiCard label="Finished Goods Stock" value={`${Number(kpis.available_fg_packets ?? 0).toFixed(0)} pkts`} />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Recent Production Batches</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Run No</th>
                  <th className="px-4 py-3 text-left font-medium">Product</th>
                  <th className="px-4 py-3 text-right font-medium">Expected</th>
                  <th className="px-4 py-3 text-right font-medium">Good Output</th>
                  <th className="px-4 py-3 text-right font-medium">Yield Var %</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recent_runs || []).map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-medium">{r.run_number}</td>
                    <td className="px-4 py-3">{r.finished_product__name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(r.expected_output_qty).toFixed(0)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(r.actual_good_output).toFixed(0)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.yield_variance_pct}%</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.is_variance_flagged ? 'VARIANCE_FLAG' : r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Admin & Owner Executive Dashboard
  const chartData = (data?.stock_breakdown || []).map((s: any) => ({
    name: s.product__name,
    value: Number(s.total_value),
    qty: Number(s.quantity_on_hand),
  }));

  return (
    <div className="space-y-6">
      <PrintLetterhead
        title={user?.role === 'OWNER' ? 'Owner & Accounting Summary' : 'Plant Operations Summary'}
        subtitle="Financial, GST, Inventory Valuation & Manufacturing Overview"
      />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {user?.role === 'OWNER' ? 'Owner & Accounting Summary' : 'Plant Operations Dashboard'}
          </h2>
          <p className="text-sm text-slate-500">Real-time financial, GST, inventory valuation, and manufacturing metrics</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Summary</span>
          </button>
          {user?.role === 'ADMIN' && (
            <Link
              to="/benchmark"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
            >
              <span>Open Benchmark Verification</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
        <KpiCard label="Total Invoiced Revenue" value={`₹${Number(kpis.total_revenue ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} />
        <KpiCard label="Collected Payments" value={`₹${Number(kpis.total_collected ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} />
        <KpiCard label="Customer Outstanding" value={`₹${Number(kpis.total_outstanding ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} />
        <KpiCard label="GST Liability Collected" value={`₹${Number(kpis.total_gst_collected ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
        <KpiCard label="RM & Pkg Stock Value" value={`₹${Number(kpis.rm_and_pkg_stock_value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} />
        <KpiCard label="Finished Goods On Hand" value={`${Number(kpis.available_fg_packets ?? 0).toFixed(0)} pkts`} />
        <KpiCard label="Latest Cost / Packet" value={`₹${Number(kpis.latest_cost_per_packet ?? 0).toFixed(2)}`} />
        <KpiCard label="Variance Flags (>3%)" value={String(kpis.flagged_production_runs ?? 0)} highlight={Number(kpis.flagged_production_runs) > 0} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:block">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 print-avoid-break">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Inventory Valuation by Material (INR)</h3>
            <span className="text-xs text-slate-500">Weighted-Average Basis</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} interval={0} angle={-15} textAnchor="end" />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(v: any) => [`₹${Number(v).toFixed(2)}`, 'Stock Value']} />
                <Bar dataKey="value" fill="#b45309" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between no-print">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Quick Workflow Actions</h3>
            <div className="space-y-2 text-sm">
              <Link to="/sales" className="block px-3 py-2.5 rounded-md border border-slate-200 hover:bg-slate-50 font-medium text-slate-800">
                Verify Pending Sales Orders ({kpis.pending_orders ?? 0})
              </Link>
              <Link to="/inventory" className="block px-3 py-2.5 rounded-md border border-slate-200 hover:bg-slate-50 font-medium text-slate-800">
                Inspect Stock Balances & Ledger
              </Link>
              <Link to="/reports" className="block px-3 py-2.5 rounded-md border border-slate-200 hover:bg-slate-50 font-medium text-slate-800">
                Generate Monthly GST & Cost Reports
              </Link>
              <Link to="/audit" className="block px-3 py-2.5 rounded-md border border-slate-200 hover:bg-slate-50 font-medium text-slate-800">
                Review Immutable Audit Logs ({data?.recent_audit_count ?? 0})
              </Link>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
            Estimated Gross Margin: <span className="font-mono font-semibold text-slate-900">{kpis.latest_gross_margin_pct ?? 0}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 print-avoid-break">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${highlight ? 'text-rose-700' : 'text-slate-900'}`}>
        {value}
      </div>
    </div>
  );
}
