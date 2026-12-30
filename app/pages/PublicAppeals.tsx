import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import { AlertCircle, CheckCircle2, Gavel, Scale } from 'lucide-react';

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

export default function PublicAppeals() {
  const { id } = useParams();
  const [appeals, setAppeals] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    if (id) {
      api
        .get(`/public-appeals?id=${encodeURIComponent(id)}`)
        .then((d: any) => {
          setDetail(d.appeal || null);
          setAppeals([]);
        })
        .catch((err: any) => setError(err.data?.error || 'Appeal not found'))
        .finally(() => setLoading(false));
      return;
    }
    api
      .get('/public-appeals')
      .then((d: any) => setAppeals(d.appeals || []))
      .catch((err: any) => setError(err.data?.error || 'Could not load appeals'))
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
        <Link to="/public/appeals" className="btn-secondary mt-4">Back to appeals</Link>
      </div>
    );
  }

  if (detail) {
    return (
      <div className="space-y-5">
        <Link to="/public/appeals" className="link inline-flex items-center gap-1.5">
          <Scale className="h-4 w-4" /> All appeals
        </Link>
        <div className="surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-bold text-ink-900">{detail.title}</h1>
            <span className={statusStyles[detail.status] || 'badge-neutral'}>{statusLabels[detail.status] || detail.status}</span>
          </div>
          {detail.complaint_title && (
            <p className="mt-1 text-xs text-ink-500">Complaint: <span className="font-medium text-ink-700">{detail.complaint_title}</span></p>
          )}
          <p className="mt-1 text-xs text-ink-400">{formatDateTime(detail.created_at)}</p>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink-700">{detail.description}</p>
          {detail.decision && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">Decision</p>
              <p className="mt-1 whitespace-pre-wrap">{detail.decision}</p>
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
        <h1 className="page-title">Public appeals</h1>
        <p className="page-subtitle">
          Appeals raised against complaints, with review outcomes once decided.
        </p>
      </div>

      {appeals.length === 0 ? (
        <div className="surface p-10 text-center">
          <Gavel className="mx-auto h-8 w-8 text-ink-300" />
          <p className="mt-2 text-sm text-ink-500">No appeals recorded yet.</p>
        </div>
      ) : (
        <div className="surface divide-y divide-ink-100">
          {appeals.map((a: any) => (
            <Link key={a.id} to={`/public/appeals/${a.id}`} className="block p-4 transition hover:bg-ink-50/70 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-ink-900">{a.title}</p>
                <span className={statusStyles[a.status] || 'badge-neutral'}>{statusLabels[a.status] || a.status}</span>
              </div>
              {a.complaint_title && (
                <p className="mt-1 text-xs text-ink-500">Complaint: <span className="font-medium text-ink-700">{a.complaint_title}</span></p>
              )}
              <p className="mt-1 text-xs text-ink-400">{formatDateTime(a.created_at)}</p>
              <p className="mt-2 line-clamp-2 text-sm text-ink-600">{a.description}</p>
              {a.decision && (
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
