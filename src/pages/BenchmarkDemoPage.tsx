import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Play, Printer, RotateCcw } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { ErrorBanner } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';

interface BenchmarkValidation {
  flour_closing_kg: string;
  oil_closing_litres: string;
  pouches_closing_pieces: string;
  cartons_closing_pieces: string;
  fg_after_dispatch_packets: string;
  yield_variance_pct: string;
  oil_consumption_variance_pct: string;
  retailer_a_taxable: string;
  retailer_a_cgst: string;
  retailer_a_sgst: string;
  retailer_a_total: string;
  retailer_a_outstanding: string;
  distributor_b_shortage: string;
  total_production_cost: string;
  cost_per_good_packet: string;
}

const EXPECTED_BENCHMARK: Array<{ key: keyof BenchmarkValidation; label: string; expected: string; check: (actual: string) => boolean }> = [
  { key: 'flour_closing_kg', label: 'Flour Closing Stock', expected: '120.000 kg', check: (a) => Number(a) === 120 },
  { key: 'oil_closing_litres', label: 'Cooking Oil Closing Stock', expected: '19.500 litres', check: (a) => Number(a) === 19.5 },
  { key: 'pouches_closing_pieces', label: '200 g Pouches Closing Stock (188 good + 6 damaged deducted)', expected: '306.000 pieces', check: (a) => Number(a) === 306 },
  { key: 'cartons_closing_pieces', label: 'Cartons Closing Stock', expected: '21.000 pieces', check: (a) => Number(a) === 21 },
  { key: 'fg_after_dispatch_packets', label: 'Finished Murukku After Dispatch (50 + 188 - 150)', expected: '88.000 packets', check: (a) => Number(a) === 88 },
  { key: 'yield_variance_pct', label: 'Production Yield Variance (188 vs 200)', expected: '-6.00%', check: (a) => Number(a) === -6 },
  { key: 'oil_consumption_variance_pct', label: 'Oil Consumption Variance (10.5 L vs 10 L)', expected: '+5.00%', check: (a) => Number(a) === 5 },
  { key: 'retailer_a_taxable', label: 'Retailer A Taxable Amount (150 × ₹50)', expected: '₹7,500.00', check: (a) => Number(a) === 7500 },
  { key: 'retailer_a_cgst', label: 'Retailer A CGST (2.5% Tamil Nadu)', expected: '₹187.50', check: (a) => Number(a) === 187.5 },
  { key: 'retailer_a_sgst', label: 'Retailer A SGST (2.5% Tamil Nadu)', expected: '₹187.50', check: (a) => Number(a) === 187.5 },
  { key: 'retailer_a_total', label: 'Retailer A Invoice Total', expected: '₹7,875.00', check: (a) => Number(a) === 7875 },
  { key: 'retailer_a_outstanding', label: 'Retailer A Outstanding After ₹4,000 Payment', expected: '₹3,875.00', check: (a) => Number(a) === 3875 },
  { key: 'distributor_b_shortage', label: 'Distributor B Order Shortage (120 req vs 88 avail)', expected: '32.000 packets', check: (a) => Number(a) === 32 },
  { key: 'total_production_cost', label: 'Total Batch Cost (RM + Pkg + ₹1,200 Labour + ₹600 Gas)', expected: '₹5,855.00', check: (a) => Number(a) === 5855 },
  { key: 'cost_per_good_packet', label: 'Cost Per Good Packet (₹5,855 / 188)', expected: '₹31.1436', check: (a) => Math.abs(Number(a) - 31.1436) < 0.01 },
];

export function BenchmarkDemoPage() {
  const qc = useQueryClient();
  const [validations, setValidations] = useState<BenchmarkValidation | null>(null);
  const [summaryMeta, setSummaryMeta] = useState<{ po_number: string; run_number: string; invoice_number: string; receipt_number: string } | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const runMutation = useMutation({
    mutationFn: async (mode: 'seed_only' | 'execute_all') =>
      (await apiClient.post('/audit/benchmark/run/', { mode, reset: mode === 'seed_only' })).data,
    onSuccess: (data, mode) => {
      setErrMsg('');
      qc.invalidateQueries();
      if (mode === 'execute_all') {
        setValidations(data.validations);
        setSummaryMeta({
          po_number: data.po_number,
          run_number: data.run_number,
          invoice_number: data.invoice_number,
          receipt_number: data.receipt_number,
        });
        setStatusMsg('All 11 mandatory benchmark operations executed cleanly in PostgreSQL.');
      } else {
        setValidations(null);
        setStatusMsg('Workspace reset to opening benchmark state (ready for manual step-by-step walkthrough).');
      }
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  return (
    <div className="space-y-6">
      <PrintLetterhead
        title="Mandatory Benchmark Scenario Verification"
        subtitle="Murukku 200 g End-to-End 11-Step Order-to-Audit Proof"
      />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Mandatory Benchmark Scenario Verification</h2>
          <p className="text-sm text-slate-500">Murukku 200 g end-to-end 11-step operational proof across Purchases, Production, Sales, GST, Payments & Costing</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            disabled={runMutation.isPending}
            onClick={() => runMutation.mutate('seed_only')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Opening Stock</span>
          </button>
          <button
            type="button"
            disabled={runMutation.isPending}
            onClick={() => runMutation.mutate('execute_all')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md"
          >
            <Play className="w-4 h-4" />
            <span>{runMutation.isPending ? 'Executing...' : 'Run All 11 Benchmark Steps'}</span>
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="no-print">
          <ErrorBanner message={errMsg} />
        </div>
      )}
      {statusMsg && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between gap-4 print-avoid-break">
          <span>{statusMsg}</span>
          {summaryMeta && (
            <span className="font-mono text-xs text-emerald-800">
              {summaryMeta.po_number} · {summaryMeta.run_number} · {summaryMeta.invoice_number} · {summaryMeta.receipt_number}
            </span>
          )}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Expected vs Actual Benchmark Calculations</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Validation Metric</th>
                <th className="px-4 py-3 text-right font-medium">Expected Benchmark</th>
                <th className="px-4 py-3 text-right font-medium">Actual Database Value</th>
                <th className="px-4 py-3 text-left font-medium">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {EXPECTED_BENCHMARK.map((item) => {
                const actual = validations ? validations[item.key] : null;
                const passed = actual !== null ? item.check(actual) : null;
                return (
                  <tr key={item.key} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-800 font-medium">{item.label}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">{item.expected}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {actual !== null ? actual : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {passed === null ? (
                        <span className="text-xs text-slate-400">Pending execution</span>
                      ) : passed ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Verified Exact Match</span>
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-rose-700">Mismatch</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
