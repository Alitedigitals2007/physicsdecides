import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { localInputToIso, formatDateRange } from '../lib/schedule';
import {
  ArrowLeft, Plus, X, RefreshCw, ClipboardCheck, CalendarDays, ArrowRight,
  AlertCircle, CheckCircle2, Search, ShieldCheck, Trash2,
} from 'lucide-react';

function stateTone(state: string) {
  switch (state) {
    case 'published':
      return 'badge-success';
    case 'closed':
      return 'badge-warning';
    case 'open':
    case 'active':
      return 'badge-info';
    default:
      return 'badge-neutral';
  }
}

export default function Screening() {
  const { user } = useAuth();
  const isOwner = user?.role === 'platform_owner';
  const [exercises, setExercises] = useState<any[]>([]);
  const [elections, setElections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState({
    title: '',
    description: '',
    instructions: '',
    election_id: '',
    starts_at: '',
    ends_at: '',
    pass_mark: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data: any = await api.get('/screening');
      setExercises(data.exercises || []);
      setError('');
    } catch (err: any) {
      setError(err.data?.error || 'Could not load screening exercises');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isOwner) return;
    api
      .get('/elections')
      .then((d: any) => setElections(d.elections || []))
      .catch(() => {});
  }, [isOwner]);

  const createExercise = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!form.title.trim()) {
      setError('Screening title is required');
      return;
    }
    const starts_at = localInputToIso(form.starts_at);
    const ends_at = localInputToIso(form.ends_at);
    if (starts_at && ends_at && new Date(ends_at).getTime() <= new Date(starts_at).getTime()) {
      setError('Closing time must be after the opening time');
      return;
    }
    setBusy(true);
    try {
      await api.post('/screening', {
        title: form.title.trim(),
        description: form.description.trim(),
        instructions: form.instructions.trim(),
        election_id: form.election_id || null,
        starts_at,
        ends_at,
        pass_mark: form.pass_mark ? Number(form.pass_mark) : 0,
      });
      setMessage('Screening exercise created.');
      setForm({ title: '', description: '', instructions: '', election_id: '', starts_at: '', ends_at: '', pass_mark: '' });
      setShowForm(false);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not create screening exercise');
    } finally {
      setBusy(false);
    }
  };

  const removeExercise = async (exerciseId: string, title: string) => {
    if (!window.confirm(`Delete screening exercise "${title}" and all of its applicants, criteria and results? This cannot be undone.`)) return;
    setError('');
    setMessage('');
    try {
      await api.del(`/screening?id=${exerciseId}`);
      setMessage(`Screening exercise "${title}" deleted.`);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete screening exercise');
    }
  };

  const filtered = exercises.filter((e) => {
    const q = query.trim().toLowerCase();
    return !q || `${e.title} ${e.description || ''}`.toLowerCase().includes(q);
  });

  const electionName = (electionId?: string | null) => {
    if (!electionId) return null;
    return elections.find((e) => e.id === electionId)?.name || null;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/dashboard" className="link inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="page-title mt-2">Screening Centre</h1>
          <p className="page-subtitle">
            {isOwner
              ? 'Build screening criteria, add applicants, assign officers, and publish approved results.'
              : 'Review your assigned applicants and submit scores against the configured criteria.'}
          </p>
        </div>
        {isOwner && (
          <button onClick={() => setShowForm((v) => !v)} className="btn-primary self-start">
            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showForm ? 'Close form' : 'New screening exercise'}
          </button>
        )}
      </div>

      {!isOwner && (
        <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-brand-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <p>
            Scoring access only. The platform owner configures sections, criteria, applicant details and results publication.
            You can view your queue and submit your own assessments.
          </p>
        </div>
      )}

      {message && (
        <div className="animate-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {isOwner && showForm && (
        <form onSubmit={createExercise} className="surface animate-fade-up border-brand-200 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <h2 className="section-title">Create screening exercise</h2>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Screening title *</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="input"
                placeholder="Graduate Teaching Assistant Screening"
              />
            </div>
            <div>
              <label className="label">Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input"
                placeholder="Short summary shown to officers"
              />
            </div>
            <div>
              <label className="label">Linked election (optional)</label>
              <select
                value={form.election_id}
                onChange={(e) => setForm({ ...form, election_id: e.target.value })}
                className="input"
              >
                <option value="">No linked election</option>
                {elections.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.session})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Opens at</label>
              <input
                value={form.starts_at}
                onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
                type="datetime-local"
                className="input"
              />
            </div>
            <div>
              <label className="label">Closes at</label>
              <input
                value={form.ends_at}
                onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
                type="datetime-local"
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Instructions for officers</label>
              <textarea
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                rows={3}
                className="input"
                placeholder="Explain how each criterion should be scored..."
              />
            </div>
            <div>
              <label className="label">Pass mark (optional)</label>
              <input
                value={form.pass_mark}
                onChange={(e) => setForm({ ...form, pass_mark: e.target.value })}
                type="number"
                min="0"
                step="0.01"
                className="input"
                placeholder="e.g. 60"
              />
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {busy ? 'Creating...' : 'Create exercise'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercises..."
            className="input pl-10"
          />
        </div>
        <button onClick={load} className="btn-ghost btn-sm self-start sm:self-auto">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-white/70" />
          ))}
        </div>
      ) : filtered.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((e) => (
            <div key={e.id} className="surface surface-hover animate-fade-up flex flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold leading-snug text-ink-900">{e.title}</h2>
                  {e.description && <p className="mt-1 line-clamp-2 text-sm text-ink-500">{e.description}</p>}
                </div>
                <span className={`${stateTone(e.state)} shrink-0 capitalize`}>{e.state}</span>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                {(e.starts_at || e.ends_at) && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {formatDateRange(e.starts_at, e.ends_at)}
                  </span>
                )}
                {electionName(e.election_id) && (
                  <span className="rounded-full bg-brand-50 px-2.5 py-1 font-medium text-brand-700">
                    {electionName(e.election_id)}
                  </span>
                )}
                {e.pass_mark !== null && e.pass_mark !== undefined && Number(e.pass_mark) > 0 && (
                  <span className="rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">
                    Pass mark {e.pass_mark}
                  </span>
                )}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
                <span className="text-xs text-ink-400">
                  {isOwner ? 'Configure sheet, applicants and results' : 'Open your scoring queue'}
                </span>
                <div className="flex items-center gap-2">
                  {isOwner && (
                    <button
                      onClick={() => removeExercise(e.id, e.title)}
                      className="btn-danger btn-sm"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  )}
                  <Link
                    to={`/screening/${e.id}`}
                    className="btn-primary btn-sm"
                  >
                    {isOwner ? 'Manage' : 'Open scoring'} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-white/60 p-12 text-center">
          <ClipboardCheck className="mx-auto h-9 w-9 text-ink-300" />
          <h2 className="mt-3 font-display text-base font-bold text-ink-800">No screening exercises yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">
            {isOwner
              ? 'Create a screening exercise to configure criteria, add applicants and assign screening officers.'
              : 'Once the platform owner creates a screening exercise it will appear here.'}
          </p>
          {isOwner && (
            <button onClick={() => setShowForm(true)} className="btn-primary mt-5">
              <Plus className="h-4 w-4" /> New screening exercise
            </button>
          )}
        </div>
      )}
    </div>
  );
}
