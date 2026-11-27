import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { PrintLetterhead } from '../components/PrintLetterhead';
import { formatAuditEntries, formatEnumCode, formatRole } from '../utils/formatters';
import type { AuditLogEntry, PaginatedResponse } from '../types/erp';

export function AuditLogPage() {
  const [search, setSearch] = useState('');

  const { data: logs, isLoading, isError, error } = useQuery({
    queryKey: ['audit-logs', search],
    queryFn: async () => {
      const q = search ? `?search=${encodeURIComponent(search)}&page_size=100` : '?page_size=100';
      return (await apiClient.get<PaginatedResponse<AuditLogEntry>>(`/audit/logs/${q}`)).data.results;
    },
  });

  return (
    <div className="space-y-6 print-landscape">
      <PrintLetterhead title="Immutable System Audit Trail" subtitle={search ? `Filtered: ${search}` : 'Complete Transaction History'} />

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Immutable System Audit Trail</h2>
          <p className="text-sm text-slate-500">Complete transaction history with user identity, role, timestamp, action, and changed values</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Audit Log</span>
          </button>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, entity, reference, user..."
            className="w-72 px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
        {isLoading ? (
          <TableLoadingState rows={8} />
        ) : isError ? (
          <div className="p-4">
            <ErrorBanner message={extractApiError(error)} />
          </div>
        ) : (logs || []).length === 0 ? (
          <EmptyState title="No audit entries found" description="Operational actions across modules are logged here automatically." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Timestamp</th>
                  <th className="px-4 py-3 text-left font-medium">User / Role</th>
                  <th className="px-4 py-3 text-left font-medium">Action</th>
                  <th className="px-4 py-3 text-left font-medium">Entity</th>
                  <th className="px-4 py-3 text-left font-medium">Previous Values</th>
                  <th className="px-4 py-3 text-left font-medium">Updated Values</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(logs || []).map((log) => {
                  const oldEntries = formatAuditEntries(log.old_values);
                  const newEntries = formatAuditEntries(log.new_values);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50 align-top">
                      <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-medium text-slate-900">{log.username || 'System'}</span>
                        <span className="text-slate-400"> · </span>
                        <span className="text-slate-600">{formatRole(log.user_role)}</span>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                        {formatEnumCode(log.action)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="text-slate-700">{log.entity_type}</span>
                        {log.entity_ref ? <span className="font-mono text-slate-500"> · {log.entity_ref}</span> : null}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 max-w-xs">
                        {oldEntries.length > 0 ? (
                          <div className="space-y-0.5">
                            {oldEntries.map((entry, idx) => (
                              <div key={idx}>
                                <span className="font-medium text-slate-700">{entry.label}:</span>{' '}
                                <span>{entry.value}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700 max-w-xs">
                        {newEntries.length > 0 ? (
                          <div className="space-y-0.5">
                            {newEntries.map((entry, idx) => (
                              <div key={idx}>
                                <span className="font-medium text-slate-900">{entry.label}:</span>{' '}
                                <span>{entry.value}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          '—'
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
    </div>
  );
}
