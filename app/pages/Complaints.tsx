import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { MessageSquare, Plus, Scale } from 'lucide-react';

const STATUSES = ['open', 'investigating', 'resolved', 'dismissed', 'closed'];
const CATEGORIES = [
  { value: 'eligibility', label: 'Eligibility' },
  { value: 'voting', label: 'Voting' },
  { value: 'screening', label: 'Screening' },
  { value: 'conduct', label: 'Conduct' },
  { value: 'procedure', label: 'Procedure' },
  { value: 'other', label: 'Other' },
];
const statusStyles: Record<string, string> = {
  open: 'bg-amber-100 text-amber-800',
  investigating: 'bg-blue-100 text-blue-700',
  resolved: 'bg-green-100 text-green-700',
  dismissed: 'bg-gray-200 text-gray-700',
  closed: 'bg-gray-200 text-gray-700',
};

export default function Complaints() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const [complaints, setComplaints] = useState<any[]>([]);
  const [elections, setElections] = useState<any[]>([]);
  const [exercises, setExercises] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('eligibility');
  const [description, setDescription] = useState('');
  const [electionId, setElectionId] = useState('');
  const [exerciseId, setExerciseId] = useState('');

  const [editing, setEditing] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    return api
      .get('/complaints')
      .then((d: any) => setComplaints(d.complaints || []))
      .catch((err: any) => setError(err.data?.error || 'Could not load complaints'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (role === 'platform_owner' || role === 'election_officer') {
      api.get('/elections').then((d: any) => setElections(d.elections || [])).catch(() => {});
      api.get('/screening').then((d: any) => setExercises(d.exercises || [])).catch(() => {});
    } else if (role === 'screening_officer') {
      api.get('/screening').then((d: any) => setExercises(d.exercises || [])).catch(() => {});
    }
  }, [role]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      await api.post('/complaints', {
        title,
        description,
        category,
        election_id: electionId || undefined,
        screening_exercise_id: exerciseId || undefined,
      });
      setTitle('');
      setDescription('');
      setCategory('eligibility');
      setElectionId('');
      setExerciseId('');
      setMessage('Complaint recorded');
      await load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not submit complaint');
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
      await api.patch(`/complaints?id=${editing.id}`, {
        status: editing.status,
        decision: editing.decision,
        decision_reason: editing.decision_reason,
      });
      setEditing(null);
      setMessage('Complaint updated');
      await load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not update complaint');
    } finally {
      setSaving(false);
    }
  };

  const targetLabel = (c: any) => {
    if (c.election_id) {
      const el = elections.find((x) => x.id === c.election_id);
      return `Election: ${el?.name ?? c.election_id}`;
    }
    if (c.screening_exercise_id) {
      const ex = exercises.find((x) => x.id === c.screening_exercise_id);
      return `Screening: ${ex?.title ?? c.screening_exercise_id}`;
    }
    return 'General';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <MessageSquare size={22} className="text-brand-600" />
        <h1 className="text-2xl font-bold text-gray-900">Complaints</h1>
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Submit Complaint</h2>
        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Related election (optional)</label>
            <select value={electionId} onChange={(e) => setElectionId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
              <option value="">None</option>
              {elections.map((el) => (
                <option key={el.id} value={el.id}>{el.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Related screening exercise (optional)</label>
            <select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
              <option value="">None</option>
              {exercises.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="md:col-span-2">
            <button type="submit" disabled={submitting} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-70">
              <Plus size={16} className="inline mr-1" /> {submitting ? 'Submitting...' : 'Submit complaint'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Recorded Complaints ({complaints.length})</h2>
        {loading ? (
          <p className="text-gray-500 text-sm">Loading...</p>
        ) : complaints.length === 0 ? (
          <p className="text-gray-500 text-sm">No complaints recorded yet.</p>
        ) : (
          <div className="space-y-4">
            {complaints.map((c: any) => (
              <div key={c.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">{c.title}</h3>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${statusStyles[c.status] || 'bg-gray-100 text-gray-700'}`}>{c.status}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      {c.category} • {targetLabel(c)} • {new Date(c.created_at).toLocaleString()}
                      {c.submitted_by_name ? ` • by ${c.submitted_by_name}` : ''}
                    </p>
                    <p className="text-sm text-gray-700 mt-2 whitespace-pre-wrap">{c.description}</p>
                    {c.decision && (
                      <p className="text-sm text-gray-700 mt-2">
                        <span className="font-medium">Decision:</span> {c.decision}
                        {c.decision_reason ? ` — ${c.decision_reason}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setEditing({ id: c.id, status: c.status, decision: c.decision ?? '', decision_reason: c.decision_reason ?? '' })}
                      className="px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg"
                    >
                      Manage
                    </button>
                    <Link to={`/appeals?complaint_id=${c.id}`} className="px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg flex items-center gap-1">
                      <Scale size={14} /> Appeals
                    </Link>
                  </div>
                </div>
                {editing?.id === c.id && (
                  <form onSubmit={saveEdit} className="mt-4 border-t border-gray-100 pt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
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
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Decision reason</label>
                      <input value={editing.decision_reason} onChange={(e) => setEditing({ ...editing, decision_reason: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
                    </div>
                    <div className="md:col-span-3 flex gap-2">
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
