import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useNow } from '../lib/useNow';
import { formatDateRange } from '../lib/schedule';
import {
  ArrowLeft, Users, CalendarDays, Clock3, Award, CheckCircle2, ShieldCheck,
  AlertCircle, Table2,
} from 'lucide-react';

function statusTone(state?: string) {
  if (!state) return 'badge-neutral';
  switch (String(state || '').toLowerCase()) {
    case 'published':
      return 'badge-success';
    case 'approved':
      return 'badge-info';
    case 'under_review':
      return 'badge-warning';
    default:
      return 'badge-neutral';
  }
}

export default function ScreeningPublic() {
  const { id } = useParams();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const now = useNow(1000);

  useEffect(() => {
    api
      .get(`/public?screening_exercise_id=${id}`)
      .then((d: any) => setData(d))
      .catch((err: any) => setError(err.data?.error || 'Screening exercise not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-40 animate-pulse rounded-3xl bg-white/70" />
        <div className="h-52 animate-pulse rounded-2xl bg-white/70" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md py-8">
        <div className="surface p-6 text-center sm:p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertCircle className="h-7 w-7" />
          </span>
          <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Screening exercise unavailable</h1>
          <p className="mt-2 text-sm text-ink-500">{error || 'Screening exercise not found'}</p>
          <Link to="/public" className="btn-secondary mt-6">Back to public elections</Link>
        </div>
      </div>
    );
  }

  const { exercise, applicants, results } = data;
  const exercisePublished = exercise?.state === 'published';

  return (
    <div className="space-y-5">
      <Link to="/public" className="link inline-flex items-center gap-1.5">
        <ArrowLeft className="h-4 w-4" /> All public elections
      </Link>

      {exercisePublished ? (
        <div className="relative isolate overflow-hidden rounded-3xl border border-ink-200/70 bg-gradient-to-br from-brand-700 via-brand-600 to-brand-900 px-5 py-7 text-white sm:px-8 sm:py-9">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${statusTone(exercise.state)} inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize`}>
                {exercise.state}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium capitalize backdrop-blur">
                {exercise.title}
              </span>
              {exercise.pass_mark !== undefined && Number(exercise.pass_mark) > 0 && (
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium backdrop-blur">
                  Pass mark {exercise.pass_mark}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold leading-tight sm:text-3xl">{exercise.title}</h1>
            {exercise.description && (
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/80 sm:text-base">
                {exercise.description}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 font-medium backdrop-blur">
                <CalendarDays className="h-3.5 w-3.5" /> {formatDateRange(exercise.starts_at, exercise.ends_at)}
              </span>
              {exercise.ends_at && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 font-medium backdrop-blur">
                  {exercise.ends_at ? 'Closed' : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="relative isolate overflow-hidden rounded-3xl border border-ink-200/70 bg-ink-100/30 p-5 sm:p-6 text-ink-800">
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight sm:text-3xl">{exercise?.title || 'Screening exercise'}</h1>
          <p className="mt-2 text-sm text-ink-500">
            {exercise?.state || 'draft'} — results not yet published.
          </p>
        </div>
      )}

      {results.length ? (
        <div className="surface animate-fade-up overflow-hidden p-5 sm:p-6">
          <h2 className="section-title">Published results</h2>
          <p className="mt-1 text-sm text-ink-500">
            {results.length} applicant{(results.length === 1 ? '' : 's')} who passed the pass mark.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="data-table w-full">
              <thead>
                <tr>
                  <th className="text-[11px] font-medium uppercase tracking-wide text-ink-400">Applicant</th>
                  <th className="text-[11px] font-medium uppercase tracking-wide text-ink-400">Total score</th>
                  <th className="text-[11px] font-medium uppercase tracking-wide text-ink-400">Pass mark</th>
                  <th className="text-[11px] font-medium uppercase tracking-wide text-ink-400">Status</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r: any, idx: number) => {
                  const applicant = applicants?.find((a: any) => a.id === r.applicant_id);
                  const applicantName = applicant?.full_name || '—';
                  const totalScore = r.total_score?.toString() || '—';
                  const passMark = Number(exercise?.pass_mark || 0) > 0 ? Number(exercise.pass_mark) : '—';
                  const isPass = passMark !== '—' && Number(r.total_score || 0) >= Number(passMark);
                  const status = isPass ? 'Pass' : 'Fail';
                  return (
                    <tr key={idx}>
                      <td className="font-medium text-ink-900">{applicantName}</td>
                      <td className="font-display font-bold text-ink-900">{totalScore}</td>
                      <td className="text-sm text-ink-500">{passMark}</td>
                      <td className={`${statusTone(r.state)} capitalize`}>
                        {status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="surface animate-fade-up p-8 text-center sm:p-10">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
            <Table2 className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm text-ink-500">No published results yet.</p>
          <p className="mx-auto mt-1 text-sm text-ink-500">
            The screening exercise has not been published, or no results have passed the pass mark.
          </p>
        </div>
      )}
    </div>
  );
}