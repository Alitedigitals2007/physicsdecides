import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { History, Download, Search } from 'lucide-react';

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

export default function AuditLogs() {
  const [filters, setFilters] = useState<AuditFilters>(initialFilters);
  const [applied, setApplied] = useState<AuditFilters>(initialFilters);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const exportFile = async (format: 'csv' | 'xlsx') => {
    setError('');
    const label = format === 'csv' ? 'CSV' : 'Excel';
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
    }
  };

  const page = Math.floor(applied.offset / applied.limit) + 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History size={22} className="text-brand-600" />
          <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => exportFile('csv')} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg">
            <Download size={16} className="inline mr-1" /> Export CSV
          </button>
          <button onClick={() => exportFile('xlsx')} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg">
            <Download size={16} className="inline mr-1" /> Export Excel
          </button>
        </div>
      </div>

      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <form onSubmit={applySearch} className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
          <input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="action, record, reason..." className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Action</label>
          <input value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} placeholder="e.g. login" className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Affected record</label>
          <input value={filters.affectedRecord} onChange={(e) => setFilters({ ...filters, affectedRecord: e.target.value })} placeholder="e.g. elections" className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
          <input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
          <input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Page size</label>
          <select value={filters.limit} onChange={(e) => setFilters({ ...filters, limit: Number(e.target.value) })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
            {[50, 100, 250, 500].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <button type="submit" className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">
            <Search size={16} className="inline mr-1" /> Apply filters
          </button>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left">
                <th className="px-3 py-2 text-gray-500 font-medium">Timestamp</th>
                <th className="px-3 py-2 text-gray-500 font-medium">Actor</th>
                <th className="px-3 py-2 text-gray-500 font-medium">Action</th>
                <th className="px-3 py-2 text-gray-500 font-medium">Record</th>
                <th className="px-3 py-2 text-gray-500 font-medium">Reason</th>
                <th className="px-3 py-2 text-gray-500 font-medium">Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">Loading...</td></tr>
              ) : logs.length ? (
                logs.map((log: any) => (
                  <tr key={log.id} className="border-b border-gray-100 align-top">
                    <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{new Date(log.timestamp).toLocaleString()}</td>
                    <td className="px-3 py-2 text-gray-700">
                      {log.actor_name || log.actor_email ? (
                        <>
                          <div className="font-medium text-gray-900">{log.actor_name || '—'}</div>
                          <div className="text-xs text-gray-500">{log.actor_email}</div>
                        </>
                      ) : (
                        <span className="text-gray-400">system</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-gray-900 font-medium">{log.action}</td>
                    <td className="px-3 py-2 text-gray-600">
                      <div>{log.affected_record}</div>
                      {log.affected_record_id && <div className="text-xs text-gray-400 break-all">{log.affected_record_id}</div>}
                    </td>
                    <td className="px-3 py-2 text-gray-600">{log.reason || '—'}</td>
                    <td className="px-3 py-2 text-gray-600">
                      {log.metadata ? (
                        <details>
                          <summary className="cursor-pointer text-brand-600 text-xs font-medium">View</summary>
                          <pre className="mt-1 text-xs bg-gray-50 border border-gray-200 rounded p-2 max-w-xs overflow-x-auto">{JSON.stringify(log.metadata, null, 2)}</pre>
                        </details>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">No audit logs match the filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between mt-4">
          <span className="text-sm text-gray-500">Page {page}</span>
          <div className="flex gap-2">
            <button
              onClick={() => setApplied({ ...applied, offset: Math.max(0, applied.offset - applied.limit) })}
              disabled={applied.offset === 0 || loading}
              className="px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg disabled:opacity-50"
            >
              Previous
            </button>
            <button
              onClick={() => setApplied({ ...applied, offset: applied.offset + applied.limit })}
              disabled={logs.length < applied.limit || loading}
              className="px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
