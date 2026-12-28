import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Archive, Download, Trash2, Eye, Clock, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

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
    try {
      const d: any = await api.get(`/archives?id=${row.id}`);
      setDetail(d.archive);
    } catch (err: any) {
      setError(err.data?.error || 'Could not load archive');
    }
  };

  const download = async (row: ArchiveRow) => {
    setError('');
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
    }
  };

  const remove = async (row: ArchiveRow) => {
    if (!confirm(`Delete archive "${row.name}"? The snapshot will be permanently removed.`)) return;
    setError('');
    setMessage('');
    try {
      await api.del(`/archives?id=${row.id}`);
      setMessage('Archive deleted.');
      if (detail?.id === row.id) setDetail(null);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete archive');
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Archive size={22} className="text-brand-600" /> Archives &amp; Retention
        </h1>
        {isOwner && (
          <button
            onClick={purgeExpired}
            disabled={busy}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw size={15} /> Purge Expired
          </button>
        )}
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      {isOwner && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Create archive snapshot</h2>
          <p className="text-xs text-gray-500">
            Creates an immutable JSON snapshot of an election or screening exercise and marks it archived.
            Expired archives can be purged once their retention period ends.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => {
                  setType(e.target.value as 'election' | 'screening');
                  setTargetId('');
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="election">Election</option>
                <option value="screening">Screening exercise</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Record</label>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
              >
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Retention (days)</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div className="flex items-end">
              <button
                onClick={create}
                disabled={busy}
                className="w-full px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-60"
              >
                Create Archive
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description (optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 2026 departmental elections — final certified archive"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left">
                <th className="px-3 py-3 text-gray-500 font-medium">Name</th>
                <th className="px-3 py-3 text-gray-500 font-medium">Type</th>
                <th className="px-3 py-3 text-gray-500 font-medium">Archived</th>
                <th className="px-3 py-3 text-gray-500 font-medium">Retention until</th>
                <th className="px-3 py-3 text-gray-500 font-medium">Archived by</th>
                <th className="px-3 py-3 text-gray-500 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">Loading...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">No archives yet.</td></tr>
              ) : (
                items.map((row) => (
                  <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-3 py-3">
                      <p className="text-gray-900 font-medium">{row.name}</p>
                      {row.description && <p className="text-xs text-gray-500">{row.description}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${row.election_id ? 'bg-brand-100 text-brand-700' : 'bg-green-100 text-green-700'}`}>
                        {row.election_id ? 'Election' : 'Screening'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-gray-600 whitespace-nowrap">
                      {new Date(row.archived_at).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {row.retention_until ? (
                        <span className={`inline-flex items-center gap-1 text-gray-600 ${isExpired(row) ? 'text-red-600' : ''}`}>
                          <Clock size={13} /> {new Date(row.retention_until).toLocaleDateString()}
                          {isExpired(row) && <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded">expired</span>}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="px-3 py-3 text-gray-600">{row.archived_by_name || '—'}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => view(row)} className="p-1.5 text-gray-500 hover:text-brand-600 hover:bg-gray-100 rounded" title="View snapshot">
                          <Eye size={15} />
                        </button>
                        <button onClick={() => download(row)} className="p-1.5 text-gray-500 hover:text-brand-600 hover:bg-gray-100 rounded" title="Download JSON">
                          <Download size={15} />
                        </button>
                        {isOwner && (
                          <button onClick={() => remove(row)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-gray-100 rounded" title="Delete archive">
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-gray-900">{detail.name}</h2>
              <p className="text-xs text-gray-500">
                {detail.description || 'No description'} · archived {new Date(detail.archived_at).toLocaleString()}
              </p>
            </div>
            <button onClick={() => setDetail(null)} className="text-sm text-gray-500 hover:underline">Close</button>
          </div>
          {detail.snapshot?.counts && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {Object.entries(detail.snapshot.counts).map(([key, value]) => (
                <div key={key} className="bg-gray-50 border border-gray-200 rounded-lg p-2">
                  <p className="text-xs text-gray-500 capitalize">{key.replace(/_/g, ' ')}</p>
                  <p className="text-sm font-semibold text-gray-900">{String(value)}</p>
                </div>
              ))}
            </div>
          )}
          <details>
            <summary className="text-sm text-brand-600 cursor-pointer hover:underline">View snapshot JSON</summary>
            <pre className="mt-2 text-xs bg-gray-900 text-gray-100 p-3 rounded-lg overflow-auto max-h-96">
              {JSON.stringify(detail.snapshot, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
