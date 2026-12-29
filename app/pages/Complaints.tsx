import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/schedule';
import {
  CheckCircle2, Loader2, MessageSquare, Pencil, Plus, Scale, X,
} from 'lucide-react';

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
  open: 'badge-warning',
  investigating: 'badge-info',
  resolved: 'badge-success',
  dismissed: 'badge-neutral',
  closed: 'badge-neutral',
};
const statusLabels: Record<string, string> = {
  open: 'Open',
  investigating: 'Investigating',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
  closed: 'Closed',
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
      return `Election: ${el?.name ?? 'Linked election'}`;
    }
    if (c.screening_exercise_id) {
      const ex = exercises.find((x) => x.id === c.screening_exercise_id);
      return `Screening: ${ex?.title ?? 'Linked screening exercise'}`;
    }
    return 'General';
  };

  const categoryLabel = (value: string) =>
    CATEGORIES.find((c) => c.value === value)?.label || value;

  const openCount = complaints.filter((c) => c.status === 'open' || c.status === 'investigating').length;
  const resolvedCount = complaints.filter((c) => c.status === 'resolved' || c.status === 'closed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <MessageSquare className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Governance</p>
            <h1 className="page-title">Complaints</h1>
            <p className="page-subtitle">Record concerns, track investigations, and issue transparent decisions.</p>
          </div>
        </div>
        <Link to="/appeals" className="btn-secondary shrink-0 self-start">
          <Scale className="h-4 w-4" /> View appeals
        </Link>
      </div>

      {message && (
        <div className="animate-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
        <div className="surface p-3.5">
          <p className="text-xs text-ink-500">Total</p>
          <p className="font-display text-xl font-bold text-ink-900">{complaints.length}</p>
        </div>
        <div className="surface p-3.5">
          <p className="text-xs text-ink-500">Open</p>
          <p className="font-display text-xl font-bold text-amber-600">{openCount}</p>
        </div>
        <div className="surface p-3.5">
          <p className="text-xs text-ink-500">Resolved</p>
          <p className="font-display text-xl font-bold text-emerald-600">{resolvedCount}</p>
        </div>
      </div>

      <div className="surface animate-fade-up p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-brand-600" />
          <h2 className="section-title">Submit complaint</h2>
        </div>
        <p className="mt-1 text-sm text-ink-500">Describe the issue clearly so it can be investigated fairly.</p>
        <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="label">Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Brief summary of the concern"
              className="input"
            />
          </div>
          <div>
            <label className="label">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          {(elections.length > 0 || role === 'platform_owner' || role === 'election_officer') && (
            <div>
              <label className="label">Related election (optional)</label>
              <select value={electionId} onChange={(e) => setElectionId(e.target.value)} className="input">
                <option value="">None</option>
                {elections.map((el) => (
                  <option key={el.id} value={el.id}>{el.name}</option>
                ))}
              </select>
            </div>
          )}
          {(exercises.length > 0 || role === 'platform_owner' || role === 'screening_officer') && (
            <div>
              <label className="label">Related screening exercise (optional)</label>
              <select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className="input">
                <option value="">None</option>
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>
            </div>
          )}
          <div className="md:col-span-2">
            <label className="label">Description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What happened, when, and who was affected?"
              className="input"
            />
          </div>
          <div className="md:col-span-2">
            <button type="submit" disabled={submitting} className="btn-primary w-full sm:w-auto">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {submitting ? 'Submitting...' : 'Submit complaint'}
            </button>
          </div>
        </form>
      </div>

      <div className="surface animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-brand-600" />
            <h2 className="section-title">Recorded complaints</h2>
          </div>
          <span className="badge-neutral">{complaints.length}</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" /> Loading complaints...
          </div>
        ) : complaints.length === 0 ? (
          <div className="p-10 text-center">
            <MessageSquare className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No complaints recorded yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-ink-100">
            {complaints.map((c: any) => (
              <div key={c.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink-900">{c.title}</h3>
                      <span className={statusStyles[c.status] || 'badge-neutral'}>
                        {statusLabels[c.status] || c.status}
                      </span>
                      <span className="badge-neutral">{categoryLabel(c.category)}</span>
                    </div>
                    <p className="mt-1 text-xs text-ink-400">
                      {targetLabel(c)} · {formatDateTime(c.created_at)}
                      {c.submitted_by_name ? ` · by ${c.submitted_by_name}` : ''}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-700">
                      {c.description}
                    </p>
                    {c.decision && (
                      <div className="mt-3 rounded-xl border border-ink-200 bg-ink-50 p-3 text-sm text-ink-700">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Decision</p>
                        <p className="mt-1 whitespace-pre-wrap break-words">
                          {c.decision}
                          {c.decision_reason ? ` — ${c.decision_reason}` : ''}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
                    <button
                      onClick={() =>
                        setEditing({
                          id: c.id,
                          status: c.status,
                          decision: c.decision ?? '',
                          decision_reason: c.decision_reason ?? '',
                        })
                      }
                      className="btn-secondary btn-sm"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Manage
                    </button>
                    <Link to={`/appeals?complaint_id=${c.id}`} className="btn-ghost btn-sm">
                      <Scale className="h-3.5 w-3.5" /> Appeals
                    </Link>
                  </div>
                </div>

                {editing?.id === c.id && (
                  <form
                    onSubmit={saveEdit}
                    className="mt-4 grid grid-cols-1 gap-4 rounded-2xl border border-ink-200 bg-ink-50/60 p-4 md:grid-cols-3"
                  >
                    <div>
                      <label className="label">Status</label>
                      <select
                        value={editing.status}
                        onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                        className="input bg-white"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{statusLabels[s] || s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">Decision</label>
                      <input
                        value={editing.decision}
                        onChange={(e) => setEditing({ ...editing, decision: e.target.value })}
                        className="input bg-white"
                      />
                    </div>
                    <div>
                      <label className="label">Decision reason</label>
                      <input
                        value={editing.decision_reason}
                        onChange={(e) => setEditing({ ...editing, decision_reason: e.target.value })}
                        className="input bg-white"
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row md:col-span-3">
                      <button type="submit" disabled={saving} className="btn-primary">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        {saving ? 'Saving...' : 'Save changes'}
                      </button>
                      <button type="button" onClick={() => setEditing(null)} className="btn-secondary">
                        <X className="h-4 w-4" /> Cancel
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
