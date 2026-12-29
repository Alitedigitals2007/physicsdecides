import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import {
  ArrowLeft, CheckCircle2, Gavel, Loader2, Pencil, Plus, Scale, X,
} from 'lucide-react';

const STATUSES = ['open', 'under_review', 'resolved', 'dismissed', 'closed'];
const statusStyles: Record<string, string> = {
  open: 'badge-warning',
  under_review: 'badge-info',
  resolved: 'badge-success',
  dismissed: 'badge-neutral',
  closed: 'badge-neutral',
};
const statusLabels: Record<string, string> = {
  open: 'Open',
  under_review: 'Under review',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
  closed: 'Closed',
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
    const query = complaintFilter ? `?complaint_id=${encodeURIComponent(complaintFilter)}` : '';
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
    return c?.title ?? 'Complaint';
  };

  const activeCount = appeals.filter((a) => a.status === 'open' || a.status === 'under_review').length;
  const resolvedCount = appeals.filter((a) => a.status === 'resolved').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Scale className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Governance</p>
            <h1 className="page-title">Appeals</h1>
            <p className="page-subtitle">Review and resolve appeals raised against election or screening complaints.</p>
          </div>
        </div>
        <Link to="/complaints" className="btn-secondary shrink-0 self-start">
          <ArrowLeft className="h-4 w-4" /> Complaints
        </Link>
      </div>

      {complaintFilter && (
        <div className="flex flex-col gap-2 rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-sm text-brand-800 sm:flex-row sm:items-center sm:justify-between">
          <span className="break-words">
            Filtered to complaint:{' '}
            <span className="font-semibold">
              {complaints.find((c) => c.id === complaintFilter)?.title ?? 'Selected complaint'}
            </span>
          </span>
          <button
            onClick={() => setSearchParams({})}
            className="shrink-0 self-start text-left font-semibold underline underline-offset-2 hover:text-brand-950 sm:self-auto"
          >
            Show all appeals
          </button>
        </div>
      )}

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
          <p className="font-display text-xl font-bold text-ink-900">{appeals.length}</p>
        </div>
        <div className="surface p-3.5">
          <p className="text-xs text-ink-500">Active</p>
          <p className="font-display text-xl font-bold text-amber-600">{activeCount}</p>
        </div>
        <div className="surface p-3.5">
          <p className="text-xs text-ink-500">Resolved</p>
          <p className="font-display text-xl font-bold text-emerald-600">{resolvedCount}</p>
        </div>
      </div>

      <div className="surface animate-fade-up p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-brand-600" />
          <h2 className="section-title">Submit appeal</h2>
        </div>
        <p className="mt-1 text-sm text-ink-500">Appeals are linked to an existing complaint for traceability.</p>
        <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="label">Complaint</label>
            <select
              required
              value={complaintId}
              onChange={(e) => setComplaintId(e.target.value)}
              className="input"
            >
              <option value="">Select complaint...</option>
              {complaints.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({statusLabels[c.status] || c.status})
                </option>
              ))}
            </select>
            {complaints.length === 0 && (
              <p className="field-hint">
                No complaints available yet. <Link to="/complaints" className="link">Record a complaint first</Link>.
              </p>
            )}
          </div>
          <div className="md:col-span-2">
            <label className="label">Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short summary of the appeal"
              className="input"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the grounds for the appeal and any supporting details."
              className="input"
            />
          </div>
          <div className="md:col-span-2">
            <button type="submit" disabled={submitting || !complaintId} className="btn-primary w-full sm:w-auto">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {submitting ? 'Submitting...' : 'Submit appeal'}
            </button>
          </div>
        </form>
      </div>

      <div className="surface animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Gavel className="h-4 w-4 text-brand-600" />
            <h2 className="section-title">Recorded appeals</h2>
          </div>
          <span className="badge-neutral">{appeals.length}</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" /> Loading appeals...
          </div>
        ) : appeals.length === 0 ? (
          <div className="p-10 text-center">
            <Scale className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No appeals recorded yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-ink-100">
            {appeals.map((a: any) => (
              <div key={a.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink-900">{a.title}</h3>
                      <span className={statusStyles[a.status] || 'badge-neutral'}>
                        {statusLabels[a.status] || a.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-400">
                      Complaint: <span className="font-medium text-ink-600">{complaintLabel(a)}</span>
                      {' · '}
                      {formatDateTime(a.created_at)}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-700">
                      {a.description}
                    </p>
                    {a.decision && (
                      <div className="mt-3 rounded-xl border border-ink-200 bg-ink-50 p-3 text-sm text-ink-700">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Decision</p>
                        <p className="mt-1 whitespace-pre-wrap break-words">{a.decision}</p>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => setEditing({ id: a.id, status: a.status, decision: a.decision ?? '' })}
                    className="btn-secondary btn-sm shrink-0 self-start"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Manage
                  </button>
                </div>

                {editing?.id === a.id && (
                  <form
                    onSubmit={saveEdit}
                    className="mt-4 grid grid-cols-1 gap-4 rounded-2xl border border-ink-200 bg-ink-50/60 p-4 md:grid-cols-2"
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
                        placeholder="Outcome or ruling"
                        className="input bg-white"
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row md:col-span-2">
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
