import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Play, Plus, Printer, Trash2 } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import { StatusBadge } from '../components/StatusBadge';
import { formatItemType } from '../utils/formatters';
import type { BOM, PaginatedResponse, Product, ProductionRun } from '../types/erp';

interface PlanningSuggestion {
  product_id: number;
  product_sku: string;
  product_name: string;
  uom_code: string;
  pending_order_qty: string;
  available_fg_qty: string;
  shortfall_qty: string;
  active_bom_id: number | null;
  expected_per_batch: string;
  recommended_batches: number;
}

export function ProductionPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const canOperate = user?.role === 'ADMIN' || user?.role === 'PRODUCTION_SUPERVISOR';

  const [tab, setTab] = useState<'runs' | 'boms'>('runs');
  const [selectedBomId, setSelectedBomId] = useState<number>(0);
  const [batches, setBatches] = useState('1');
  const [showNewRun, setShowNewRun] = useState(false);

  // Create BOM Form state
  const [showNewBom, setShowNewBom] = useState(false);
  const [bomProductId, setBomProductId] = useState<number>(0);
  const [bomVersionLabel, setBomVersionLabel] = useState('');
  const [bomExpectedOutput, setBomExpectedOutput] = useState('200');
  const [bomTolerance, setBomTolerance] = useState('3.00');
  const [bomItems, setBomItems] = useState<Array<{ materialId: number; materialRole: 'RAW_MATERIAL' | 'PACKAGING'; standardQty: string }>>([
    { materialId: 0, materialRole: 'RAW_MATERIAL', standardQty: '40' },
  ]);

  // Post Run Modal state
  const [postingRun, setPostingRun] = useState<ProductionRun | null>(null);
  const [goodOutput, setGoodOutput] = useState('188');
  const [damagedPouches, setDamagedPouches] = useState('6');
  const [cartonsUsed, setCartonsUsed] = useState('9');
  const [labourCost, setLabourCost] = useState('1200');
  const [utilityCost, setUtilityCost] = useState('600');
  const [materialActuals, setMaterialActuals] = useState<Record<number, string>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const { data: boms } = useQuery({
    queryKey: ['boms'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<BOM>>('/production/boms/?page_size=50')).data.results,
  });

  const { data: allProducts } = useQuery({
    queryKey: ['products'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<Product>>('/products/?page_size=100')).data.results,
  });

  const fgProducts = (allProducts || []).filter((p) => p.item_type === 'FINISHED_GOOD');
  const inputMaterials = (allProducts || []).filter((p) => p.item_type !== 'FINISHED_GOOD');

  const { data: runs, isLoading, isError, error } = useQuery({
    queryKey: ['production-runs'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<ProductionRun>>('/production/runs/?page_size=50')).data.results,
  });

  const { data: planningData } = useQuery({
    queryKey: ['production-planning-suggestions'],
    queryFn: async () => (await apiClient.get<{ results: PlanningSuggestion[] }>('/production/runs/planning_suggestions/')).data.results,
  });

  const createBomMutation = useMutation({
    mutationFn: async () => {
      const targetFg = fgProducts.find((p) => p.id === (bomProductId || fgProducts[0]?.id));
      if (!targetFg) throw new Error('No finished good product found.');
      const resolvedItems = bomItems
        .map((row) => {
          const mat = inputMaterials.find((m) => m.id === (row.materialId || inputMaterials[0]?.id));
          if (!mat) return null;
          return {
            material: mat.id,
            material_role: mat.item_type === 'PACKAGING' ? 'PACKAGING' : 'RAW_MATERIAL',
            standard_qty: Number(row.standardQty),
            uom: mat.uom,
          };
        })
        .filter(Boolean);
      return (
        await apiClient.post('/production/boms/', {
          finished_product: targetFg.id,
          version_label: bomVersionLabel,
          batch_size: 1,
          expected_output_qty: Number(bomExpectedOutput),
          output_uom: targetFg.uom,
          variance_tolerance_pct: Number(bomTolerance),
          items: resolvedItems,
        })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['boms'] });
      setShowNewBom(false);
      setBomVersionLabel('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(extractApiError(err)),
  });

  const createRunMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/production/runs/', {
          bom: selectedBomId || boms?.[0]?.id,
          run_date: new Date().toISOString().slice(0, 10),
          planned_batches: Number(batches),
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['production-runs'] });
      setShowNewRun(false);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(extractApiError(err)),
  });

  const postRunMutation = useMutation({
    mutationFn: async () => {
      if (!postingRun) return;
      const bom = (boms || []).find((b) => b.id === postingRun.bom);
      const rawItems = (bom?.items || []).filter((i) => i.material_role === 'RAW_MATERIAL');
      const consumptions = rawItems.map((item) => ({
        material: item.material,
        actual_qty: Number(materialActuals[item.material] ?? Number(item.standard_qty) * Number(postingRun.planned_batches)),
        uom: item.uom,
      }));
      return (
        await apiClient.post(`/production/runs/${postingRun.id}/post_run/`, {
          actual_good_output: Number(goodOutput),
          damaged_packaging_qty: Number(damagedPouches),
          cartons_used: Number(cartonsUsed),
          labour_cost: Number(labourCost),
          utility_cost: Number(utilityCost),
          consumptions,
        })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['production-runs'] });
      qc.invalidateQueries({ queryKey: ['stock-balances'] });
      qc.invalidateQueries({ queryKey: ['stock-ledger'] });
      qc.invalidateQueries({ queryKey: ['cost-sheets'] });
      setPostingRun(null);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(extractApiError(err)),
  });

  const openPostModal = (run: ProductionRun) => {
    const bom = (boms || []).find((b) => b.id === run.bom);
    const defaults: Record<number, string> = {};
    (bom?.items || [])
      .filter((i) => i.material_role === 'RAW_MATERIAL')
      .forEach((i) => {
        defaults[i.material] = String(Number(i.standard_qty) * Number(run.planned_batches));
      });
    setMaterialActuals(defaults);
    setGoodOutput(String(Number(run.expected_output_qty)));
    setDamagedPouches('0');
    setCartonsUsed('10');
    setLabourCost('0');
    setUtilityCost('0');
    setErrorMsg('');
    setPostingRun(run);
  };

  return (
    <div className="space-y-6 print-landscape">
      <PrintLetterhead title={tab === 'runs' ? 'Production Runs & Variance Report' : 'Bill of Materials (BOM) Specification'} />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">BOM & Production Runs</h2>
          <p className="text-sm text-slate-500">Issue raw materials, record good packets, damaged pouches & cartons, and flag variance beyond 3% tolerance</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          {canOperate && tab === 'runs' && (
            <button
              type="button"
              onClick={() => setShowNewRun((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Start Production Run</span>
            </button>
          )}
          {canOperate && tab === 'boms' && (
            <button
              type="button"
              onClick={() => setShowNewBom((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create BOM Version</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && <div className="no-print"><ErrorBanner message={errorMsg} /></div>}

      <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg w-fit no-print">
        <button
          type="button"
          onClick={() => setTab('runs')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${tab === 'runs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
        >
          Production Runs
        </button>
        <button
          type="button"
          onClick={() => setTab('boms')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${tab === 'boms' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
        >
          Bill of Materials (BOM)
        </button>
      </div>

      {showNewRun && canOperate && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end gap-4 no-print">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-medium text-slate-700 mb-1">Active BOM Formula</label>
            <select
              value={selectedBomId || boms?.[0]?.id || ''}
              onChange={(e) => setSelectedBomId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            >
              {(boms || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.finished_product_name} ({b.version_label}) — {Number(b.expected_output_qty)} {b.output_uom_code}/batch
                </option>
              ))}
            </select>
          </div>
          <div className="w-40">
            <label className="block text-xs font-medium text-slate-700 mb-1">Planned Batches</label>
            <input
              type="number"
              step="0.5"
              value={batches}
              onChange={(e) => setBatches(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowNewRun(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
              Cancel
            </button>
            <button
              type="button"
              disabled={createRunMutation.isPending}
              onClick={() => createRunMutation.mutate()}
              className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md"
            >
              Create Planned Run
            </button>
          </div>
        </div>
      )}

      {tab === 'runs' ? (
        <div className="space-y-4">
          {(planningData || []).length > 0 && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4 space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-amber-950">Order-Driven Batch Planning</h3>
                  <p className="text-xs text-amber-900">
                    Pending & approved sales orders exceed current finished-goods stock for the following items:
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(planningData || []).map((s) => (
                  <div key={s.product_id} className="bg-white border border-amber-200 rounded-md p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {s.product_name} <span className="font-mono text-slate-500">({s.product_sku})</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
                        Demand: {Number(s.pending_order_qty).toFixed(0)} · On Hand: {Number(s.available_fg_qty).toFixed(0)} · Shortfall:{' '}
                        <span className="font-semibold text-rose-700">{Number(s.shortfall_qty).toFixed(0)} {s.uom_code}</span>
                      </div>
                      {s.active_bom_id && (
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          Suggested: {s.recommended_batches} batch(es) ({Number(s.expected_per_batch).toFixed(0)}/batch)
                        </div>
                      )}
                    </div>
                    {canOperate && s.active_bom_id && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBomId(s.active_bom_id!);
                          setBatches(String(Math.max(1, s.recommended_batches)));
                          setShowNewRun(true);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md whitespace-nowrap shrink-0"
                      >
                        Plan Run
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {isLoading ? (
            <TableLoadingState />
          ) : isError ? (
            <ErrorBanner message={extractApiError(error)} />
          ) : (runs || []).length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg">
              <EmptyState title="No production runs yet" description="Start a production run from a configured BOM." />
            </div>
          ) : (
            (runs || []).map((run) => (
              <div key={run.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden print-avoid-break">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold text-slate-900">{run.run_number}</span>
                      <span className="text-sm font-medium text-slate-700">{run.finished_product_name}</span>
                      <StatusBadge status={run.status} />
                      {run.status === 'POSTED' && (
                        <StatusBadge status={run.is_variance_flagged ? 'VARIANCE_FLAG' : 'WITHIN_TOLERANCE'} />
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Date: <span className="font-mono">{run.run_date}</span> · BOM {run.bom_version} · Expected:{' '}
                      <span className="font-mono">{Number(run.expected_output_qty)} pkts</span> · Good Output:{' '}
                      <span className="font-mono font-semibold text-slate-800">{Number(run.actual_good_output)} pkts</span> · Yield Variance:{' '}
                      <span className={`font-mono font-semibold ${Math.abs(Number(run.yield_variance_pct)) > Number(run.variance_tolerance_pct) ? 'text-rose-700' : 'text-slate-800'}`}>
                        {run.yield_variance_pct}%
                      </span>{' '}
                      · Damaged Pouches: <span className="font-mono">{Number(run.damaged_packaging_qty)}</span> ({run.wastage_pct}% wastage) · Cartons:{' '}
                      <span className="font-mono">{Number(run.cartons_used)}</span>
                    </div>
                  </div>
                  {run.status !== 'POSTED' && canOperate && (
                    <button
                      type="button"
                      onClick={() => openPostModal(run)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md no-print"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Record Issues & Post Output</span>
                    </button>
                  )}
                </div>

                {run.consumptions.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5 text-left font-medium">Material</th>
                          <th className="px-4 py-2.5 text-left font-medium">Role</th>
                          <th className="px-4 py-2.5 text-right font-medium">Planned</th>
                          <th className="px-4 py-2.5 text-right font-medium">Actual</th>
                          <th className="px-4 py-2.5 text-right font-medium">Variance %</th>
                          <th className="px-4 py-2.5 text-right font-medium">Unit Cost</th>
                          <th className="px-4 py-2.5 text-right font-medium">Total Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {run.consumptions.map((c) => (
                          <tr key={c.id} className={c.is_variance_flagged ? 'bg-rose-50/60' : ''}>
                            <td className="px-4 py-2.5 font-medium text-slate-900">{c.material_name}</td>
                            <td className="px-4 py-2.5 text-slate-600">{formatItemType(c.material_role)}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">{Number(c.planned_qty).toFixed(3)} {c.uom_code}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{Number(c.actual_qty).toFixed(3)} {c.uom_code}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              <span className={`inline-flex items-center gap-1 font-semibold ${c.is_variance_flagged ? 'text-rose-700' : 'text-emerald-700'}`}>
                                {c.is_variance_flagged ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                                {Number(c.variance_pct) > 0 ? '+' : ''}
                                {c.variance_pct}%
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">₹{Number(c.unit_cost_at_issue).toFixed(4)}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">₹{Number(c.total_cost).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {showNewBom && canOperate && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 no-print">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Create New Bill of Materials (BOM)</h3>
                <button
                  type="button"
                  onClick={() =>
                    setBomItems((prev) => [
                      ...prev,
                      { materialId: inputMaterials[0]?.id || 0, materialRole: 'RAW_MATERIAL', standardQty: '10' },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Material</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Finished Product</label>
                  <select
                    value={bomProductId || fgProducts[0]?.id || ''}
                    onChange={(e) => setBomProductId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {fgProducts.map((fg) => (
                      <option key={fg.id} value={fg.id}>
                        {fg.name} ({fg.uom_code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Version Label (optional)</label>
                  <input
                    type="text"
                    placeholder="v2.0"
                    value={bomVersionLabel}
                    onChange={(e) => setBomVersionLabel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Expected Output / Batch</label>
                  <input
                    type="number"
                    value={bomExpectedOutput}
                    onChange={(e) => setBomExpectedOutput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Variance Tolerance (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={bomTolerance}
                    onChange={(e) => setBomTolerance(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="space-y-2">
                {bomItems.map((bi, idx) => {
                  const mat = inputMaterials.find((m) => m.id === (bi.materialId || inputMaterials[0]?.id));
                  return (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-7">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Raw / Packaging Material #{idx + 1}</label>
                        <select
                          value={mat?.id || ''}
                          onChange={(e) => {
                            const id = Number(e.target.value);
                            setBomItems((prev) => prev.map((r, i) => (i === idx ? { ...r, materialId: id } : r)));
                          }}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                        >
                          {inputMaterials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({formatItemType(m.item_type)} · {m.uom_code})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Standard Qty ({mat?.uom_code || ''})</label>
                        <input
                          type="number"
                          step="0.001"
                          value={bi.standardQty}
                          onChange={(e) => {
                            const v = e.target.value;
                            setBomItems((prev) => prev.map((r, i) => (i === idx ? { ...r, standardQty: v } : r)));
                          }}
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {bomItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setBomItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 text-rose-600 hover:bg-rose-50 rounded-md border border-slate-200"
                            aria-label="Remove material row"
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
                <button type="button" onClick={() => setShowNewBom(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={createBomMutation.isPending}
                  onClick={() => createBomMutation.mutate()}
                  className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md"
                >
                  {createBomMutation.isPending ? 'Saving BOM...' : 'Save Active BOM'}
                </button>
              </div>
            </div>
          )}
          {(boms || []).map((bom) => (
            <div key={bom.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {bom.finished_product_name} · {bom.version_label}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Batch Size: {Number(bom.batch_size)} · Expected Output: {Number(bom.expected_output_qty)} {bom.output_uom_code} · Tolerance: ±{bom.variance_tolerance_pct}%
                  </p>
                </div>
                <StatusBadge status={bom.is_active ? 'POSTED' : 'DRAFT'} labelOverride={bom.is_active ? 'Active BOM' : 'Archived'} />
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">SKU</th>
                    <th className="px-4 py-2.5 text-left font-medium">Material</th>
                    <th className="px-4 py-2.5 text-left font-medium">Role</th>
                    <th className="px-4 py-2.5 text-right font-medium">Standard Qty / Batch</th>
                    <th className="px-4 py-2.5 text-left font-medium">UOM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bom.items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{it.material_sku}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{it.material_name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{formatItemType(it.material_role)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">{Number(it.standard_qty).toFixed(3)}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">{it.uom_code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* Post Production Output Modal */}
      {postingRun && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 no-print" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Post Production Run {postingRun.run_number} ({postingRun.finished_product_name})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Expected Output: {Number(postingRun.expected_output_qty)} packets · Pouches deducted = Good Packets + Damaged Pouches
              </p>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">Actual Raw Material Issues</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {((boms || []).find((b) => b.id === postingRun.bom)?.items || [])
                    .filter((i) => i.material_role === 'RAW_MATERIAL')
                    .map((item) => (
                      <div key={item.id}>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          {item.material_name} ({item.uom_code})
                        </label>
                        <input
                          type="number"
                          step="0.001"
                          value={materialActuals[item.material] ?? ''}
                          onChange={(e) => setMaterialActuals((prev) => ({ ...prev, [item.material]: e.target.value }))}
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                        />
                      </div>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Actual Good Packets</label>
                  <input
                    type="number"
                    value={goodOutput}
                    onChange={(e) => setGoodOutput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Damaged Pouches (pcs)</label>
                  <input
                    type="number"
                    value={damagedPouches}
                    onChange={(e) => setDamagedPouches(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cartons Used (pcs)</label>
                  <input
                    type="number"
                    value={cartonsUsed}
                    onChange={(e) => setCartonsUsed(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Direct Labour Cost (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={labourCost}
                    onChange={(e) => setLabourCost(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Gas & Electricity Cost (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={utilityCost}
                    onChange={(e) => setUtilityCost(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button type="button" onClick={() => setPostingRun(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-md bg-white">
                Cancel
              </button>
              <button
                type="button"
                disabled={postRunMutation.isPending}
                onClick={() => postRunMutation.mutate()}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md disabled:opacity-60"
              >
                {postRunMutation.isPending ? 'Posting...' : 'Post Production & Update Stock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
