import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import {
  ChevronLeft, ChevronRight, Download, FileSpreadsheet, History, Loader2, RotateCcw, Search,
} from 'lucide-react';

interface AuditFilters {
  q: string;
  action: string;
  affectedRecord: string;
  from: string;
  to: string;
  limit: number;
  offset: number;
}

const initialFilters: AuditFilters = {
  q: '',
  action: '',
  affectedRecord: '',
  from: '',
  to: '',
  limit: 100,
  offset: 0,
};

function initials(name?: string, email?: string) {
  const source = (name || email || 'S').trim();
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'S';
}

export default function AuditLogs() {
  const [filters, setFilters] = useState<AuditFilters>(initialFilters);
  const [applied, setApplied] = useState<AuditFilters>(initialFilters);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (applied.q) params.set('q', applied.q);
    if (applied.action) params.set('action', applied.action);
    if (applied.affectedRecord) params.set('affected_record', applied.affectedRecord);
    if (applied.from) params.set('from', applied.from);
    if (applied.to) params.set('to', applied.to);
    params.set('limit', String(applied.limit));
    params.set('offset', String(applied.offset));
    api
      .get(`/audit?${params.toString()}`)
      .then((d: any) => {
        if (active) setLogs(d.logs || []);
      })
      .catch((err: any) => {
        if (active) setError(err.data?.error || 'Could not load audit logs');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied]);

  const applySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setApplied({ ...filters, offset: 0 });
  };

  const resetFilters = () => {
    setFilters(initialFilters);
    setApplied(initialFilters);
  };

  const exportFile = async (format: 'csv' | 'xlsx') => {
    setError('');
    const label = format === 'csv' ? 'CSV' : 'Excel';
    setExporting(format);
    try {
      const params = new URLSearchParams();
      if (applied.q) params.set('q', applied.q);
      if (applied.action) params.set('action', applied.action);
      if (applied.affectedRecord) params.set('affected_record', applied.affectedRecord);
      if (applied.from) params.set('from', applied.from);
      if (applied.to) params.set('to', applied.to);
      params.set('limit', '5000');
      params.set('format', format);
      const res = await fetch(`/api/audit?${params.toString()}`, { credentials: 'include' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `${label} export failed`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message || `${label} export failed`);
    } finally {
      setExporting('');
    }
  };

  const page = Math.floor(applied.offset / applied.limit) + 1;
  const hasFilters = Boolean(applied.q || applied.action || applied.affectedRecord || applied.from || applied.to);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <History className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Compliance</p>
            <h1 className="page-title">Audit Logs</h1>
            <p className="page-subtitle">Trace every privileged action across elections, screening and access control.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            onClick={() => exportFile('csv')}
            disabled={Boolean(exporting)}
            className="btn-secondary"
          >
            {exporting === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Export CSV
          </button>
          <button
            onClick={() => exportFile('xlsx')}
            disabled={Boolean(exporting)}
            className="btn-secondary"
          >
            {exporting === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            Export Excel
          </button>
        </div>
      </div>

      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
      )}

      <form onSubmit={applySearch} className="surface animate-fade-up grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <div className="sm:col-span-2">
          <label className="label">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              placeholder="action, record, reason..."
              className="input pl-10"
            />
          </div>
        </div>
        <div>
          <label className="label">Action</label>
          <input
            value={filters.action}
            onChange={(e) => setFilters({ ...filters, action: e.target.value })}
            placeholder="e.g. login"
            className="input"
          />
        </div>
        <div>
          <label className="label">Affected record</label>
          <input
            value={filters.affectedRecord}
            onChange={(e) => setFilters({ ...filters, affectedRecord: e.target.value })}
            placeholder="e.g. elections"
            className="input"
          />
        </div>
        <div>
          <label className="label">From</label>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label">To</label>
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label">Page size</label>
          <select
            value={filters.limit}
            onChange={(e) => setFilters({ ...filters, limit: Number(e.target.value) })}
            className="input"
          >
            {[50, 100, 250, 500].map((n) => (
              <option key={n} value={n}>{n} rows</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:col-span-5">
          <button type="submit" className="btn-primary">
            <Search className="h-4 w-4" /> Apply filters
          </button>
          <button type="button" onClick={resetFilters} className="btn-secondary">
            <RotateCcw className="h-4 w-4" /> Reset
          </button>
        </div>
      </form>

      <div className="surface animate-fade-up overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-brand-600" />
            <h2 className="section-title">Activity trail</h2>
          </div>
          <span className="badge-neutral">
            {logs.length} row{logs.length === 1 ? '' : 's'}{hasFilters ? ' · filtered' : ''}
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" /> Loading audit logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center">
            <History className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No audit logs match the filters.</p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="data-table" style={{ minWidth: 900 }}>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Record</th>
                    <th>Reason</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log: any) => (
                    <tr key={log.id} className="align-top">
                      <td className="whitespace-nowrap text-xs text-ink-500">{formatDateTime(log.timestamp)}</td>
                      <td>
                        {log.actor_name || log.actor_email ? (
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                              {initials(log.actor_name, log.actor_email)}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-ink-900">{log.actor_name || '—'}</div>
                              <div className="break-all text-xs text-ink-400">{log.actor_email}</div>
                            </div>
                          </div>
                        ) : (
                          <span className="badge-neutral">system</span>
                        )}
                      </td>
                      <td>
                        <span className="badge-info">{log.action}</span>
                      </td>
                      <td>
                        <div className="text-ink-700">{log.affected_record || '—'}</div>
                        {log.affected_record_id && (
                          <div className="mt-0.5 max-w-[12rem] break-all font-mono text-[11px] text-ink-400">
                            {log.affected_record_id}
                          </div>
                        )}
                      </td>
                      <td className="max-w-[14rem] break-words text-ink-600">{log.reason || '—'}</td>
                      <td>
                        {log.metadata ? (
                          <details>
                            <summary className="cursor-pointer text-xs font-semibold text-brand-600 hover:underline">
                              View
                            </summary>
                            <pre className="mt-2 max-w-xs overflow-x-auto rounded-lg border border-ink-200 bg-ink-50 p-2.5 font-mono text-[11px] text-ink-700">
                              {JSON.stringify(log.metadata, null, 2)}
                            </pre>
                          </details>
                        ) : (
                          <span className="text-ink-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-ink-100 lg:hidden">
              {logs.map((log: any) => (
                <div key={log.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="badge-info break-all">{log.action}</span>
                    <span className="shrink-0 text-right text-[11px] text-ink-400">{formatDateTime(log.timestamp)}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                      {log.actor_name || log.actor_email ? initials(log.actor_name, log.actor_email) : 'S'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-900">
                        {log.actor_name || (log.actor_email ? log.actor_email : 'System')}
                      </p>
                      {log.actor_name && log.actor_email && (
                        <p className="break-all text-xs text-ink-400">{log.actor_email}</p>
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl bg-ink-50 p-3 text-sm">
                    <p className="text-xs text-ink-400">Record</p>
                    <p className="mt-0.5 break-words text-ink-700">{log.affected_record || '—'}</p>
                    {log.affected_record_id && (
                      <p className="mt-0.5 break-all font-mono text-[11px] text-ink-400">{log.affected_record_id}</p>
                    )}
                    {log.reason && (
                      <>
                        <p className="mt-2 text-xs text-ink-400">Reason</p>
                        <p className="mt-0.5 break-words text-ink-700">{log.reason}</p>
                      </>
                    )}
                  </div>
                  {log.metadata && (
                    <details>
                      <summary className="cursor-pointer text-xs font-semibold text-brand-600 hover:underline">
                        View metadata
                      </summary>
                      <pre className="mt-2 overflow-x-auto rounded-lg border border-ink-200 bg-ink-950 p-3 font-mono text-[11px] leading-relaxed text-ink-100">
                        {JSON.stringify(log.metadata, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-ink-100 px-5 py-3.5 sm:px-6">
          <span className="text-xs text-ink-500">
            Page {page} · {logs.length} row{logs.length === 1 ? '' : 's'} per page
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setApplied({ ...applied, offset: Math.max(0, applied.offset - applied.limit) })}
              disabled={applied.offset === 0 || loading}
              className="btn-secondary btn-sm"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </button>
            <button
              onClick={() => setApplied({ ...applied, offset: applied.offset + applied.limit })}
              disabled={logs.length < applied.limit || loading}
              className="btn-secondary btn-sm"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
