import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useNow } from '../lib/useNow';
import { describeElectionTimer, formatDateRange } from '../lib/schedule';
import {
  ArrowLeft, Users, CalendarDays, Clock3, AlertCircle, Award, FileText, ChevronDown,
} from 'lucide-react';

function initials(name: string) {
  return (
    String(name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || '?'
  );
}

function statusTone(status?: string) {
  switch (String(status || '').toLowerCase()) {
    case 'active':
    case 'open':
    case 'voting':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15';
    case 'upcoming':
      return 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/15';
    case 'closed':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15';
    default:
      return 'bg-white/15 text-white backdrop-blur';
  }
}

export default function PublicElection() {
  const { id } = useParams();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const now = useNow(1000);

  useEffect(() => {
    api
      .get(`/public?election_id=${id}`)
      .then((d: any) => setData(d))
      .catch((err: any) => setError(err.data?.error || 'Election not found'))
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
          <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Election unavailable</h1>
          <p className="mt-2 text-sm text-ink-500">{error || 'Election not found'}</p>
          <Link to="/public" className="btn-secondary mt-6">Back to public elections</Link>
        </div>
      </div>
    );
  }

  const { election, positions, candidates, results } = data;
  const timer = describeElectionTimer(election, now);

  return (
    <div className="space-y-5">
      <Link to="/public" className="link inline-flex items-center gap-1.5">
        <ArrowLeft className="h-4 w-4" /> All public elections
      </Link>

      <div className="relative isolate overflow-hidden rounded-3xl border border-ink-200/70 bg-gradient-to-br from-brand-700 via-brand-600 to-brand-900 px-5 py-7 text-white sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${statusTone(election.status)} inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize`}>
              {election.status}
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium capitalize backdrop-blur">
              {election.type}
            </span>
            {election.session && (
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium backdrop-blur">
                {election.session}
              </span>
            )}
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight sm:text-3xl">{election.name}</h1>
          {election.description && (
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/80 sm:text-base">{election.description}</p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 font-medium backdrop-blur">
              <CalendarDays className="h-3.5 w-3.5" /> {formatDateRange(election.starts_at, election.ends_at)}
            </span>
            {timer.countdown && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-semibold text-brand-800">
                <Clock3 className="h-3.5 w-3.5" /> {timer.label} {timer.countdown}
              </span>
            )}
          </div>
        </div>
      </div>

      {positions.length ? (
        positions.map((p: any, index: number) => {
          const pResults = results
            .filter((r: any) => r.position_id === p.id)
            .slice()
            .sort((a: any, b: any) => {
              const voteDiff = Number(b.total_votes || 0) - Number(a.total_votes || 0);
              if (voteDiff !== 0) return voteDiff;
              return Number(b.percentage || 0) - Number(a.percentage || 0);
            });
          const candidateResults = pResults.filter((r: any) => Boolean(r.candidate_id));
          const undecidedVotes = pResults
            .filter((r: any) => !r.candidate_id)
            .reduce((sum: number, r: any) => sum + Number(r.total_votes || 0), 0);
          const votesByCandidate = new Map<string, number>(
            candidateResults.map((r: any): [string, number] => [
              String(r.candidate_id),
              Number(r.total_votes || 0),
            ])
          );
          const pCandidates = candidates
            .filter((c: any) => c.position_id === p.id)
            .slice()
            .sort((a: any, b: any) => {
              const voteDiff =
                (votesByCandidate.get(String(b.id)) ?? 0) -
                (votesByCandidate.get(String(a.id)) ?? 0);
              if (voteDiff !== 0) return voteDiff;
              return Number(a.display_order ?? 0) - Number(b.display_order ?? 0);
            });
          const topVotes = Number(candidateResults[0]?.total_votes || 0);
          const topCount = candidateResults.filter(
            (r: any) => Number(r.total_votes || 0) === topVotes
          ).length;
          const positionTie = topVotes > 0 && topCount > 1;
          const topResultId =
            topVotes > 0 && !positionTie ? candidateResults[0]?.candidate_id : null;
          return (
            <section key={p.id} className="surface animate-fade-up overflow-hidden" style={{ animationDelay: `${index * 50}ms` }}>
              <div className="border-b border-ink-100 bg-ink-50/60 px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-ink-900">{p.name}</h2>
                    {p.description && <p className="mt-1 text-sm text-ink-500">{p.description}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {positionTie && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                        <Award className="h-3 w-3" /> Tie — no winner
                      </span>
                    )}
                    {pResults.length > 0 && (
                      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                        Undecided: {undecidedVotes}
                      </span>
                    )}
                    <span className="badge-neutral inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" /> {pCandidates.length} candidate{pCandidates.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-6">
                {pCandidates.length ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {pCandidates.map((c: any) => {
                      const isWinner = c.id === topResultId;
                      return (
                      <div
                        key={c.id}
                        className={`rounded-2xl border p-4 ${
                          isWinner
                            ? 'border-amber-300 bg-gradient-to-br from-amber-50/80 via-white to-white ring-1 ring-amber-200/70'
                            : 'border-ink-100 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {c.photo_url ? (
                            <img
                              src={c.photo_url}
                              alt={c.full_name}
                              className={`h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ${
                                isWinner ? 'ring-amber-300' : 'ring-ink-200'
                              }`}
                            />
                          ) : (
                            <span
                              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold ${
                                isWinner
                                  ? 'bg-amber-100 text-amber-800 ring-2 ring-amber-200'
                                  : 'bg-brand-50 text-brand-700'
                              }`}
                            >
                              {initials(c.full_name)}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {isWinner && (
                                <span className="order-first inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-950 shadow-sm">
                                  <Award className="h-3 w-3" /> Winner
                                </span>
                              )}
                              <p className="font-semibold text-ink-900">{c.full_name}</p>
                            </div>
                            {c.biography && (
                              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-600">{c.biography}</p>
                            )}
                          </div>
                        </div>
                        {c.manifesto && (
                          <details className="group mt-3 rounded-xl border border-ink-100 bg-ink-50/50">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-ink-600">
                              <span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Manifesto</span>
                              <ChevronDown className="h-3.5 w-3.5 text-ink-400 transition group-open:rotate-180" />
                            </summary>
                            <p className="whitespace-pre-line border-t border-ink-100 px-3 py-2.5 text-sm leading-relaxed text-ink-600">
                              {c.manifesto}
                            </p>
                          </details>
                        )}
                      </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
                    No approved candidates for this position yet.
                  </p>
                )}

                {pResults.length > 0 && (
                  <div className="mt-5 rounded-2xl border border-brand-100 bg-brand-50/40 p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-brand-600" />
                      <h3 className="font-display text-sm font-bold text-ink-900">Published results</h3>
                    </div>
                    <div className="mt-3 space-y-3">
                      {candidateResults.map((r: any) => {
                        const c = candidates.find((x: any) => x.id === r.candidate_id);
                        const pct = Math.max(0, Math.min(100, Number(r.percentage) || 0));
                        return (
                          <div key={r.candidate_id}>
                            <div className="flex items-center justify-between gap-3 text-sm">
                              <span className="truncate font-medium text-ink-800">{c?.full_name ?? 'Unknown candidate'}</span>
                              <span className="shrink-0 text-xs font-semibold text-ink-600">
                                {r.total_votes} vote{Number(r.total_votes) === 1 ? '' : 's'} • {r.percentage}%
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white ring-1 ring-inset ring-brand-100">
                              <div
                                className={`h-full rounded-full ${c?.id === topResultId ? 'bg-brand-600' : 'bg-brand-300'}`}
                                style={{ width: `${pct > 0 ? Math.max(3, pct) : 0}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                      {pResults.some((r: any) => !r.candidate_id) && (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                          <span className="font-semibold">Undecided</span>
                          <span className="font-semibold">
                            {undecidedVotes} vote{undecidedVotes === 1 ? '' : 's'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          );
        })
      ) : (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-white/60 p-12 text-center">
          <Users className="mx-auto h-9 w-9 text-ink-300" />
          <p className="mt-2 text-sm text-ink-500">No positions or candidates have been published yet.</p>
        </div>
      )}
    </div>
  );
}
