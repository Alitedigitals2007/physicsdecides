import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/schedule';
import {
  Archive, Clock, Download, Eye, Loader2, Plus, RefreshCw, Trash2, X,
} from 'lucide-react';

interface ArchiveRow {
  id: string;
  election_id: string | null;
  screening_exercise_id: string | null;
  name: string;
  description: string | null;
  retention_until: string | null;
  archived_by_name: string | null;
  archived_at: string;
}

export default function Archives() {
  const { user } = useAuth();
  const isOwner = user?.role === 'platform_owner';
  const [items, setItems] = useState<ArchiveRow[]>([]);
  const [elections, setElections] = useState<any[]>([]);
  const [exercises, setExercises] = useState<any[]>([]);
  const [type, setType] = useState<'election' | 'screening'>('election');
  const [targetId, setTargetId] = useState('');
  const [description, setDescription] = useState('');
  const [retentionDays, setRetentionDays] = useState(365);
  const [detail, setDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/archives')
      .then((d: any) => {
        setItems(d.archives || []);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load archives');
        setLoading(false);
      });
    if (isOwner) {
      api.get('/elections').then((d: any) => setElections(d.elections || [])).catch(() => {});
      api.get('/screening').then((d: any) => setExercises(d.exercises || [])).catch(() => {});
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  const create = async () => {
    setError('');
    setMessage('');
    if (!targetId) {
      setError(`Select a${type === 'election' ? 'n' : ''} ${type === 'election' ? 'election' : 'screening exercise'} first`);
      return;
    }
    setBusy(true);
    try {
      const payload =
        type === 'election'
          ? { election_id: targetId, description, retention_days: Number(retentionDays) }
          : { screening_exercise_id: targetId, description, retention_days: Number(retentionDays) };
      const res: any = await api.post('/archives', payload);
      setMessage(`Archive "${res.archive?.name}" created.`);
      setTargetId('');
      setDescription('');
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not create archive');
    } finally {
      setBusy(false);
    }
  };

  const view = async (row: ArchiveRow) => {
    setError('');
    setRowBusy(row.id);
    try {
      const d: any = await api.get(`/archives?id=${row.id}`);
      setDetail(d.archive);
    } catch (err: any) {
      setError(err.data?.error || 'Could not load archive');
    } finally {
      setRowBusy('');
    }
  };

  const download = async (row: ArchiveRow) => {
    setError('');
    setRowBusy(row.id);
    try {
      const d: any = await api.get(`/archives?id=${row.id}`);
      const blob = new Blob([JSON.stringify(d.archive, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${row.name.replace(/[^a-z0-9-_]+/gi, '_')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.data?.error || 'Could not download archive');
    } finally {
      setRowBusy('');
    }
  };

  const remove = async (row: ArchiveRow) => {
    if (!confirm(`Delete archive "${row.name}"? The snapshot will be permanently removed.`)) return;
    setError('');
    setMessage('');
    setRowBusy(row.id);
    try {
      await api.del(`/archives?id=${row.id}`);
      setMessage('Archive deleted.');
      if (detail?.id === row.id) setDetail(null);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete archive');
    } finally {
      setRowBusy('');
    }
  };

  const purgeExpired = async () => {
    if (!confirm('Permanently delete all archives whose retention period has expired?')) return;
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const res: any = await api.post('/archives', { action: 'purge_expired' });
      setMessage(`Purged ${res.purged ?? 0} expired archive(s).`);
      setDetail(null);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not purge expired archives');
    } finally {
      setBusy(false);
    }
  };

  const isExpired = (row: ArchiveRow) =>
    !!row.retention_until && new Date(row.retention_until).getTime() < Date.now();

  const expiredCount = items.filter(isExpired).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Archive className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Retention</p>
            <h1 className="page-title">Archives &amp; Retention</h1>
            <p className="page-subtitle">Create immutable snapshots and manage retention lifecycles.</p>
          </div>
        </div>
        {isOwner && (
          <button onClick={purgeExpired} disabled={busy} className="btn-secondary shrink-0 self-start">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Purge expired
          </button>
        )}
      </div>

      {message && (
        <div className="animate-fade-up rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:max-w-lg">
        <div className="surface p-4">
          <p className="text-xs text-ink-500">Total archives</p>
          <p className="font-display text-2xl font-bold text-ink-900">{items.length}</p>
        </div>
        <div className="surface p-4">
          <p className="text-xs text-ink-500">Past retention</p>
          <p className={`font-display text-2xl font-bold ${expiredCount > 0 ? 'text-red-600' : 'text-ink-900'}`}>
            {expiredCount}
          </p>
        </div>
      </div>

      {isOwner && (
        <div className="surface animate-fade-up space-y-4 p-5 sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-brand-600" />
              <h2 className="section-title">Create archive snapshot</h2>
            </div>
            <p className="mt-1 text-sm text-ink-500">
              Creates an immutable JSON snapshot of an election or screening exercise and marks it archived.
              Expired archives can be purged once their retention period ends.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">Type</label>
              <select
                value={type}
                onChange={(e) => {
                  setType(e.target.value as 'election' | 'screening');
                  setTargetId('');
                }}
                className="input"
              >
                <option value="election">Election</option>
                <option value="screening">Screening exercise</option>
              </select>
            </div>
            <div>
              <label className="label">Record</label>
              <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="input">
                <option value="">Select...</option>
                {type === 'election'
                  ? elections.map((e: any) => (
                      <option key={e.id} value={e.id}>{e.name} ({e.status})</option>
                    ))
                  : exercises.map((e: any) => (
                      <option key={e.id} value={e.id}>{e.title} ({e.state})</option>
                    ))}
              </select>
            </div>
            <div>
              <label className="label">Retention (days)</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="input"
              />
              <p className="field-hint">Between 1 and 3650 days.</p>
            </div>
            <div className="flex items-end">
              <button onClick={create} disabled={busy} className="btn-primary w-full">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
                Create archive
              </button>
            </div>
          </div>

          <div>
            <label className="label">Description (optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 2026 departmental elections — final certified archive"
              className="input"
            />
          </div>
        </div>
      )}

      <div className="surface animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Archive className="h-4 w-4 text-brand-600" />
            <h2 className="section-title">Archive snapshots</h2>
          </div>
          <span className="badge-neutral">{items.length}</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" /> Loading archives...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <Archive className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No archives yet.</p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="data-table" style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Archived</th>
                    <th>Retention until</th>
                    <th>Archived by</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <p className="font-medium text-ink-900">{row.name}</p>
                        {row.description && <p className="mt-0.5 max-w-sm text-xs text-ink-500">{row.description}</p>}
                      </td>
                      <td>
                        <span className={row.election_id ? 'badge-info' : 'badge-success'}>
                          {row.election_id ? 'Election' : 'Screening'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-ink-500">{formatDateTime(row.archived_at)}</td>
                      <td className="whitespace-nowrap">
                        {row.retention_until ? (
                          <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
                            <Clock className="h-3.5 w-3.5" /> {formatDateTime(row.retention_until)}
                            {isExpired(row) && <span className="badge-danger">expired</span>}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="text-ink-600">{row.archived_by_name || '—'}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => view(row)}
                            disabled={rowBusy === row.id}
                            className="rounded-lg p-2 text-ink-500 transition hover:bg-brand-50 hover:text-brand-600 disabled:opacity-50"
                            title="View snapshot"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => download(row)}
                            disabled={rowBusy === row.id}
                            className="rounded-lg p-2 text-ink-500 transition hover:bg-brand-50 hover:text-brand-600 disabled:opacity-50"
                            title="Download JSON"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          {isOwner && (
                            <button
                              onClick={() => remove(row)}
                              disabled={rowBusy === row.id}
                              className="rounded-lg p-2 text-ink-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Delete archive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-ink-100 lg:hidden">
              {items.map((row) => (
                <div key={row.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-900">{row.name}</p>
                      {row.description && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{row.description}</p>}
                    </div>
                    <span className={`${row.election_id ? 'badge-info' : 'badge-success'} shrink-0`}>
                      {row.election_id ? 'Election' : 'Screening'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-ink-50 p-3 text-xs">
                    <div>
                      <p className="text-ink-400">Archived</p>
                      <p className="mt-0.5 text-ink-700">{formatDateTime(row.archived_at)}</p>
                    </div>
                    <div>
                      <p className="text-ink-400">Archived by</p>
                      <p className="mt-0.5 text-ink-700">{row.archived_by_name || '—'}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-ink-400">Retention until</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-ink-700">
                        {row.retention_until ? formatDateTime(row.retention_until) : '—'}
                        {isExpired(row) && <span className="badge-danger">expired</span>}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => view(row)} disabled={rowBusy === row.id} className="btn-secondary btn-sm">
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                    <button onClick={() => download(row)} disabled={rowBusy === row.id} className="btn-secondary btn-sm">
                      <Download className="h-3.5 w-3.5" /> Download
                    </button>
                    {isOwner && (
                      <button onClick={() => remove(row)} disabled={rowBusy === row.id} className="btn-danger btn-sm">
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {detail && (
        <div className="surface animate-fade-up space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="section-title break-words">{detail.name}</h2>
              <p className="mt-0.5 text-xs text-ink-400">
                {detail.description || 'No description'} · archived {formatDateTime(detail.archived_at)}
              </p>
            </div>
            <button onClick={() => setDetail(null)} className="btn-ghost btn-sm shrink-0">
              <X className="h-3.5 w-3.5" /> Close
            </button>
          </div>

          {detail.snapshot?.counts && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(detail.snapshot.counts).map(([key, value]) => (
                <div key={key} className="rounded-xl border border-ink-200 bg-ink-50 p-3">
                  <p className="text-[11px] font-medium capitalize text-ink-500">{key.replace(/_/g, ' ')}</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-ink-900">{String(value)}</p>
                </div>
              ))}
            </div>
          )}

          <details className="group">
            <summary className="cursor-pointer text-sm font-semibold text-brand-600 hover:underline">
              View snapshot JSON
            </summary>
            <pre className="mt-2 max-h-96 overflow-auto rounded-xl bg-ink-950 p-4 font-mono text-xs leading-relaxed text-ink-100">
              {JSON.stringify(detail.snapshot, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
