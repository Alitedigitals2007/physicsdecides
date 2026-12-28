import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { Scale, Plus, ArrowLeft } from 'lucide-react';

const STATUSES = ['open', 'under_review', 'resolved', 'dismissed', 'closed'];
const statusStyles: Record<string, string> = {
  open: 'bg-amber-100 text-amber-800',
  under_review: 'bg-blue-100 text-blue-700',
  resolved: 'bg-green-100 text-green-700',
  dismissed: 'bg-gray-200 text-gray-700',
  closed: 'bg-gray-200 text-gray-700',
};

export default function Appeals() {
  const [searchParams, setSearchParams] = useSearchParams();
  const complaintFilter = searchParams.get('complaint_id') || '';
  const [appeals, setAppeals] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [complaintId, setComplaintId] = useState(complaintFilter);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [editing, setEditing] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const query = complaintFilter ? `?complaint_id=${complaintFilter}` : '';
    return api
      .get(`/appeals${query}`)
      .then((d: any) => setAppeals(d.appeals || []))
      .catch((err: any) => setError(err.data?.error || 'Could not load appeals'))
      .finally(() => setLoading(false));
  }, [complaintFilter]);

  useEffect(() => {
    load();
    api.get('/complaints').then((d: any) => setComplaints(d.complaints || [])).catch(() => {});
  }, [load]);

  useEffect(() => {
    if (complaintFilter) setComplaintId(complaintFilter);
  }, [complaintFilter]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      await api.post('/appeals', { complaint_id: complaintId, title, description });
      setTitle('');
      setDescription('');
      setMessage('Appeal submitted');
      await load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not submit appeal');
    } finally {
      setSubmitting(false);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.patch(`/appeals?id=${editing.id}`, {
        status: editing.status,
        decision: editing.decision,
      });
      setEditing(null);
      setMessage('Appeal updated');
      await load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not update appeal');
    } finally {
      setSaving(false);
    }
  };

  const complaintLabel = (a: any) => {
    if (a.complaint_title) return a.complaint_title;
    const c = complaints.find((x) => x.id === a.complaint_id);
    return c?.title ?? a.complaint_id;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale size={22} className="text-brand-600" />
          <h1 className="text-2xl font-bold text-gray-900">Appeals</h1>
        </div>
        <Link to="/complaints" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
          <ArrowLeft size={16} /> Complaints
        </Link>
      </div>

      {complaintFilter && (
        <div className="text-sm text-brand-700 bg-brand-50 border border-brand-200 p-3 rounded-lg flex items-center justify-between">
          <span>Filtered to complaint: {complaints.find((c) => c.id === complaintFilter)?.title ?? complaintFilter}</span>
          <button onClick={() => setSearchParams({})} className="font-medium underline">Show all appeals</button>
        </div>
      )}
      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Submit Appeal</h2>
        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Complaint</label>
            <select required value={complaintId} onChange={(e) => setComplaintId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
              <option value="">Select complaint...</option>
              {complaints.map((c) => (
                <option key={c.id} value={c.id}>{c.title} ({c.status})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="md:col-span-2">
            <button type="submit" disabled={submitting || !complaintId} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-70">
              <Plus size={16} className="inline mr-1" /> {submitting ? 'Submitting...' : 'Submit appeal'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Recorded Appeals ({appeals.length})</h2>
        {loading ? (
          <p className="text-gray-500 text-sm">Loading...</p>
        ) : appeals.length === 0 ? (
          <p className="text-gray-500 text-sm">No appeals recorded yet.</p>
        ) : (
          <div className="space-y-4">
            {appeals.map((a: any) => (
              <div key={a.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">{a.title}</h3>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${statusStyles[a.status] || 'bg-gray-100 text-gray-700'}`}>{a.status}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Complaint: {complaintLabel(a)} • {new Date(a.created_at).toLocaleString()}
                    </p>
                    <p className="text-sm text-gray-700 mt-2 whitespace-pre-wrap">{a.description}</p>
                    {a.decision && (
                      <p className="text-sm text-gray-700 mt-2">
                        <span className="font-medium">Decision:</span> {a.decision}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => setEditing({ id: a.id, status: a.status, decision: a.decision ?? '' })}
                    className="px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg"
                  >
                    Manage
                  </button>
                </div>
                {editing?.id === a.id && (
                  <form onSubmit={saveEdit} className="mt-4 border-t border-gray-100 pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                      <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Decision</label>
                      <input value={editing.decision} onChange={(e) => setEditing({ ...editing, decision: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
                    </div>
                    <div className="md:col-span-2 flex gap-2">
                      <button type="submit" disabled={saving} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-70">
                        {saving ? 'Saving...' : 'Save changes'}
                      </button>
                      <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg">
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
