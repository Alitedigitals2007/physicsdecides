import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useNow } from '../lib/useNow';
import { describeElectionTimer, formatDateRange } from '../lib/schedule';
import {
  CheckCircle2, AlertCircle, ShieldCheck, Copy, Clock3, Lock, ArrowRight,
  RefreshCw, User, CalendarDays, ChevronDown, Check,
} from 'lucide-react';

interface Position {
  id: string;
  name: string;
  description?: string;
  seats?: number;
  max_selections?: number | null;
  allow_abstention: boolean;
}

interface Candidate {
  id: string;
  full_name: string;
  position_id: string;
  photo_url?: string | null;
  biography?: string | null;
  manifesto?: string | null;
}

interface BallotData {
  election: {
    id: string;
    name: string;
    description?: string;
    session?: string;
    starts_at?: string | null;
    ends_at?: string | null;
  };
  positions: Position[];
  candidates: Candidate[];
}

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

export default function Vote() {
  const [params] = useSearchParams();
  const electionId = params.get('election_id') || '';
  const credential = params.get('credential') || '';
  const [data, setData] = useState<BallotData | null>(null);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [abstain, setAbstain] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [copied, setCopied] = useState(false);
  const now = useNow(1000);

  useEffect(() => {
    if (!electionId || !credential) {
      setError('Missing election or voting credential');
      setLoading(false);
      return;
    }
    api
      .get(`/ballot?election_id=${electionId}&credential=${encodeURIComponent(credential)}`)
      .then((d: any) => setData(d))
      .catch((err: any) => setError(err.data?.error || 'Could not load ballot'))
      .finally(() => setLoading(false));
  }, [electionId, credential]);

  const timer = useMemo(
    () => (data ? describeElectionTimer(data.election, now) : null),
    [data, now]
  );

  const toggle = (position: Position, candidateId: string) => {
    setAbstain((a) => ({ ...a, [position.id]: false }));
    setSelections((prev) => {
      const current = prev[position.id] || [];
      const max = position.max_selections ?? 1;
      if (current.includes(candidateId)) {
        return { ...prev, [position.id]: current.filter((x) => x !== candidateId) };
      }
      if (max === 1) return { ...prev, [position.id]: [candidateId] };
      if (current.length >= max) return prev;
      return { ...prev, [position.id]: [...current, candidateId] };
    });
  };

  const answeredCount = data
    ? data.positions.filter((p) => abstain[p.id] || (selections[p.id] || []).length > 0).length
    : 0;

  const submit = async () => {
    if (!data) return;
    setError('');
    const payload = data.positions
      .map((p) => ({
        position_id: p.id,
        candidate_ids: abstain[p.id] ? [] : selections[p.id] || [],
        abstain: !!abstain[p.id],
      }))
      .filter((s) => s.abstain || s.candidate_ids.length > 0);
    if (!payload.length) {
      setError('Please make at least one selection before submitting.');
      return;
    }
    if (payload.length < data.positions.length) {
      const remaining = data.positions.length - payload.length;
      if (!window.confirm(`${remaining} position${remaining === 1 ? ' has' : 's have'} no selection or abstention. Submit your ballot anyway?`)) {
        return;
      }
    }
    setSubmitting(true);
    try {
      const res: any = await api.post('/ballot', { election_id: electionId, credential, selections: payload });
      setReceipt(res?.receipt || '');
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err.data?.error || 'Could not submit ballot');
    } finally {
      setSubmitting(false);
    }
  };

  const copyReceipt = async () => {
    try {
      await navigator.clipboard.writeText(receipt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="h-28 animate-pulse rounded-2xl bg-white/70" />
        <div className="h-64 animate-pulse rounded-2xl bg-white/70" />
        <div className="h-64 animate-pulse rounded-2xl bg-white/70" />
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="relative isolate mx-auto max-w-xl overflow-hidden rounded-3xl border border-ink-200/70 bg-gradient-to-b from-emerald-50/70 via-white to-brand-50/40 px-4 py-10 sm:px-8 sm:py-14">
        <div className="text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-bold text-ink-900">Ballot submitted</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-500">
            Your vote has been recorded anonymously. The receipt below confirms the ballot was accepted without revealing your choices.
          </p>
        </div>
        {receipt && (
          <div className="surface mt-6 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Your receipt code</p>
              <button onClick={copyReceipt} className="btn-secondary btn-sm">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-2 break-all rounded-xl bg-ink-50 px-3 py-2.5 font-mono text-sm text-ink-900">{receipt}</p>
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              Keep this code to confirm your ballot was recorded. It does not reveal how you voted.
            </p>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {receipt && (
            <Link
              to={`/verify?election_id=${encodeURIComponent(electionId)}&receipt=${encodeURIComponent(receipt)}`}
              className="btn-primary"
            >
              <ShieldCheck className="h-4 w-4" /> Verify receipt
            </Link>
          )}
          <Link to="/public" className="btn-secondary">Public elections</Link>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto max-w-md py-8">
        <div className="surface p-6 text-center sm:p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertCircle className="h-7 w-7" />
          </span>
          <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Ballot unavailable</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-500">{error || 'Invalid ballot link'}</p>
          <Link to="/public" className="btn-secondary mt-6">Public elections</Link>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const windowClosed = timer?.state === 'ended';

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-28 sm:pb-8">
      <div className="surface animate-fade-up overflow-hidden">
        <div className="relative bg-gradient-to-br from-brand-700 via-brand-600 to-brand-800 p-5 text-white sm:p-7">
          <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide backdrop-blur">
              <Lock className="h-3.5 w-3.5" /> Secret ballot
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold leading-tight sm:text-3xl">{data.election.name}</h1>
            {data.election.description && (
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/80">{data.election.description}</p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 font-medium backdrop-blur">
                <CalendarDays className="h-3.5 w-3.5" />
                {formatDateRange(data.election.starts_at, data.election.ends_at)}
              </span>
              {timer && timer.countdown && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-semibold text-brand-800">
                  <Clock3 className="h-3.5 w-3.5" />
                  {timer.label} {timer.countdown}
                </span>
              )}
              {timer?.state === 'not_scheduled' && (
                <span className="rounded-full bg-white/15 px-2.5 py-1 font-medium">No voting window limit</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-ink-100 bg-white px-5 py-3 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <span>Select your preferred candidate(s) for each position. Review carefully before submitting.</span>
          <span className="font-semibold text-ink-700">{answeredCount} / {data.positions.length} answered</span>
        </div>
      </div>

      {windowClosed && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> The voting window has ended. New ballots can no longer be submitted.
        </div>
      )}
      {error && (
        <div className="animate-fade-up flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {data.positions.map((p, index) => {
        const pCandidates = data.candidates
          .filter((c) => c.position_id === p.id)
          .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
        const max = p.max_selections ?? 1;
        const chosen = selections[p.id] || [];
        const isAbstain = !!abstain[p.id];
        return (
          <section key={p.id} className="surface animate-fade-up overflow-hidden" style={{ animationDelay: `${index * 60}ms` }}>
            <div className="flex flex-col gap-2 border-b border-ink-100 bg-ink-50/60 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-ink-900">{p.name}</h2>
                  <span className="badge-info">
                    {isAbstain ? 'Abstaining' : `${chosen.length}/${max} selected`}
                  </span>
                </div>
                {p.description && <p className="mt-1 text-sm leading-relaxed text-ink-500">{p.description}</p>}
              </div>
              <span className="shrink-0 text-xs font-medium text-ink-500">
                {max > 1 ? `Choose up to ${max}` : 'Choose one'}
              </span>
            </div>

            <div className="space-y-2.5 p-4 sm:p-5">
              {pCandidates.map((c) => {
                const selected = chosen.includes(c.id);
                const atLimit = !selected && !isAbstain && chosen.length >= max;
                return (
                  <div
                    key={c.id}
                    role={max > 1 ? 'checkbox' : 'radio'}
                    aria-checked={selected}
                    aria-disabled={isAbstain || atLimit}
                    tabIndex={isAbstain || atLimit ? -1 : 0}
                    onClick={() => {
                      if (!isAbstain && !atLimit) toggle(p, c.id);
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !isAbstain && !atLimit) {
                        e.preventDefault();
                        toggle(p, c.id);
                      }
                    }}
                    className={`relative flex gap-3 rounded-2xl border p-3.5 transition sm:gap-4 sm:p-4 ${
                      selected
                        ? 'border-brand-400 bg-brand-50/70 ring-2 ring-brand-100'
                        : atLimit
                          ? 'cursor-not-allowed border-ink-100 bg-ink-50/40 opacity-60'
                          : 'cursor-pointer border-ink-200 bg-white hover:border-brand-200 hover:bg-brand-50/30'
                    } ${isAbstain ? 'cursor-not-allowed opacity-60' : ''}`}
                  >
                    {c.photo_url ? (
                      <img
                        src={c.photo_url}
                        alt={c.full_name}
                        className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-ink-200 sm:h-20 sm:w-20"
                      />
                    ) : (
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-50 font-display text-lg font-bold text-brand-700 sm:h-20 sm:w-20">
                        {initials(c.full_name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink-900">{c.full_name}</p>
                          {c.biography && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-500 sm:text-sm">{c.biography}</p>
                          )}
                        </div>
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                            selected
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-ink-300 bg-white text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      {(c.biography || c.manifesto) && (
                        <details className="group mt-2" onClick={(e) => e.stopPropagation()}>
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-800">
                            View profile &amp; manifesto
                            <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
                          </summary>
                          <div className="mt-2 space-y-2 rounded-xl border border-ink-100 bg-white/80 p-3 text-xs leading-relaxed text-ink-600 sm:text-sm">
                            {c.biography && (
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">Biography</p>
                                <p className="mt-0.5 whitespace-pre-line">{c.biography}</p>
                              </div>
                            )}
                            {c.manifesto && (
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">Manifesto</p>
                                <p className="mt-0.5 whitespace-pre-line">{c.manifesto}</p>
                              </div>
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                  </div>
                );
              })}

              {!pCandidates.length && (
                <div className="rounded-xl border border-dashed border-ink-200 p-6 text-center">
                  <User className="mx-auto h-6 w-6 text-ink-300" />
                  <p className="mt-2 text-sm text-ink-500">No approved candidates for this position.</p>
                </div>
              )}

              {p.allow_abstention && (
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition sm:p-4 ${
                    isAbstain
                      ? 'border-ink-400 bg-ink-50 ring-2 ring-ink-100'
                      : 'border-ink-200 bg-white hover:border-ink-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isAbstain}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAbstain((a) => ({ ...a, [p.id]: checked }));
                      if (checked) setSelections((prev) => ({ ...prev, [p.id]: [] }));
                    }}
                    className="sr-only"
                  />
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition ${
                      isAbstain ? 'border-ink-700 bg-ink-700 text-white' : 'border-ink-300 bg-white text-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink-900">Abstain from this position</p>
                    <p className="text-xs text-ink-500">Record a blank vote and clear any selection above.</p>
                  </div>
                </label>
              )}
            </div>
          </section>
        );
      })}

      {!data.positions.length && (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-white/60 p-10 text-center">
          <p className="text-sm text-ink-500">No positions are available on this ballot yet.</p>
        </div>
      )}

      {data.positions.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200/80 bg-white/90 p-3 backdrop-blur-xl safe-bottom sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <div className="hidden flex-1 text-xs text-ink-500 sm:block">
              {answeredCount} of {data.positions.length} position(s) answered. Ballots are anonymous and final once submitted.
            </div>
            <button
              onClick={submit}
              disabled={submitting || windowClosed || !data.positions.length}
              className="btn-primary w-full sm:w-auto sm:min-w-[220px]"
            >
              {submitting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {submitting ? 'Submitting...' : 'Submit ballot'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
