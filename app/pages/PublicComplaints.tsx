import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import { AlertCircle, BellRing, CheckCircle2, Loader2, MessageSquare } from 'lucide-react';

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

const categoryLabels: Record<string, string> = {
  eligibility: 'Eligibility',
  voting: 'Voting',
  screening: 'Screening',
  conduct: 'Conduct',
  procedure: 'Procedure',
  general: 'General',
  other: 'Other',
};

export default function PublicComplaints() {
  const { id } = useParams();
  const [complaints, setComplaints] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    if (id) {
      api
        .get(`/public-complaints?id=${encodeURIComponent(id)}`)
        .then((d: any) => {
          setDetail(d.complaint || null);
          setComplaints([]);
        })
        .catch((err: any) => setError(err.data?.error || 'Complaint not found'))
        .finally(() => setLoading(false));
      return;
    }
    api
      .get('/public-complaints')
      .then((d: any) => setComplaints(d.complaints || []))
      .catch((err: any) => setError(err.data?.error || 'Could not load complaints'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-56 animate-pulse rounded-lg bg-ink-200" />
        <div className="surface h-40 animate-pulse bg-ink-100/60" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="surface p-10 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-red-400" />
        <p className="mt-2 text-ink-600">{error}</p>
        <Link to="/public/complaints" className="btn-secondary mt-4">Back to complaints</Link>
      </div>
    );
  }

  if (detail) {
    const appeals = detail.appeals || [];
    return (
      <div className="space-y-5">
        <Link to="/public/complaints" className="link inline-flex items-center gap-1.5">
          <BellRing className="h-4 w-4" /> All complaints
        </Link>
        <div className="surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-bold text-ink-900">{detail.title}</h1>
            <span className={statusStyles[detail.status] || 'badge-neutral'}>{statusLabels[detail.status] || detail.status}</span>
            <span className="badge-neutral">{categoryLabels[detail.category] || detail.category || 'General'}</span>
          </div>
          <p className="mt-1 text-xs text-ink-400">
            {formatDateTime(detail.created_at)}
            {detail.submitted_by_name ? ` • by ${detail.submitted_by_name}` : ''}
          </p>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink-700">{detail.description}</p>
          {detail.decision && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">Decision</p>
              <p className="mt-1 whitespace-pre-wrap">{detail.decision}</p>
              {detail.decision_reason && <p className="mt-1 text-xs text-emerald-700">{detail.decision_reason}</p>}
            </div>
          )}
          {appeals.length > 0 && (
            <div className="mt-6 space-y-3">
              <h2 className="font-display text-sm font-bold text-ink-900">Appeals</h2>
              {appeals.map((a: any) => (
                <div key={a.id} className="rounded-xl border border-ink-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink-900">{a.title}</p>
                    <span className={statusStyles[a.status] || 'badge-neutral'}>{statusLabels[a.status] || a.status}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-ink-600">{a.description}</p>
                  {a.decision && (
                    <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
                      <span className="font-semibold">Decision: </span>{a.decision}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-medium text-brand-600">Governance</p>
        <h1 className="page-title">Public complaints</h1>
        <p className="page-subtitle">
          Complaints raised for this election are shown here with their current status and decisions.
        </p>
      </div>

      {complaints.length === 0 ? (
        <div className="surface p-10 text-center">
          <MessageSquare className="mx-auto h-8 w-8 text-ink-300" />
          <p className="mt-2 text-sm text-ink-500">No complaints recorded yet.</p>
        </div>
      ) : (
        <div className="surface divide-y divide-ink-100">
          {complaints.map((c: any) => (
            <Link key={c.id} to={`/public/complaints/${c.id}`} className="block p-4 transition hover:bg-ink-50/70 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-ink-900">{c.title}</p>
                <span className={statusStyles[c.status] || 'badge-neutral'}>{statusLabels[c.status] || c.status}</span>
                <span className="badge-neutral">{categoryLabels[c.category] || c.category || 'General'}</span>
              </div>
              <p className="mt-1 text-xs text-ink-400">{formatDateTime(c.created_at)}</p>
              <p className="mt-2 line-clamp-2 text-sm text-ink-600">{c.description}</p>
              {c.decision && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Decision published
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
