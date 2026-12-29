import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useNow } from '../lib/useNow';
import { formatDateRange, getVotingWindowState } from '../lib/schedule';
import {
  ShieldCheck, CheckCircle2, AlertCircle, ArrowRight, RefreshCw, Lock, CalendarDays, UserCheck,
} from 'lucide-react';

export default function Accreditation() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [verified, setVerified] = useState(false);
  const [credential, setCredential] = useState<any>(null);
  const [anon, setAnon] = useState<{ electionId: string; credential: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(token));
  const [using, setUsing] = useState(false);
  const now = useNow(1000);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .get(`/accreditation?token=${encodeURIComponent(token)}`)
      .then((data: any) => {
        if (data.valid) {
          setCredential({ voter: data.voter, election: data.election, credentialId: data.credentialId });
          setVerified(true);
        } else {
          setError(data.error || 'Invalid credential');
        }
      })
      .catch((err: any) => setError(err.data?.error || err.message || 'Verification failed'))
      .finally(() => setLoading(false));
  }, [token]);

  const useCredential = async () => {
    if (!credential) return;
    setUsing(true);
    setError('');
    try {
      const res: any = await api.post('/accreditation', { action: 'use', credentialId: credential.credentialId });
      setAnon({ electionId: res.electionId, credential: res.anonymousCredential });
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Could not accredit');
    } finally {
      setUsing(false);
    }
  };

  const election = credential?.election;
  const windowState = election ? getVotingWindowState(election, now) : null;
  const windowText = election
    ? windowState === 'open'
      ? 'Voting is open now'
      : windowState === 'upcoming'
        ? 'Voting has not opened yet'
        : windowState === 'ended'
          ? 'Voting window has ended'
          : 'No voting window scheduled'
    : '';

  return (
    <div className="relative isolate overflow-hidden rounded-3xl border border-ink-200/70 bg-gradient-to-b from-ink-50 via-white to-brand-50/40 px-4 py-10 sm:px-6 sm:py-16">
      <div className="pointer-events-none absolute -left-24 top-0 -z-10 h-72 w-72 rounded-full bg-brand-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 -z-10 h-72 w-72 rounded-full bg-accent-400/20 blur-3xl" />

      <div className="mx-auto w-full max-w-lg">
        <div className="mb-6 text-center">
          <Link to="/" className="inline-flex items-center gap-2 font-display text-lg font-bold text-ink-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-glow">
              <ShieldCheck className="h-5 w-5" />
            </span>
            Electionary
          </Link>
        </div>

        <div className="surface animate-fade-up overflow-hidden p-6 sm:p-8">
          {!token ? (
            <div className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertCircle className="h-7 w-7" />
              </span>
              <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Invalid accreditation link</h1>
              <p className="mt-2 text-sm text-ink-500">
                No accreditation token was provided. Open the link from your voting invitation email, or ask the election team to resend it.
              </p>
              <Link to="/public" className="btn-secondary mt-6">Public elections</Link>
            </div>
          ) : anon ? (
            <div className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-7 w-7" />
              </span>
              <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Accreditation complete</h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">
                Your eligibility has been verified. You now have a one-time anonymous voting credential that is not linked to your identity.
              </p>
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-ink-100 bg-ink-50/70 p-3 text-left text-xs text-ink-500">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
                Keep this browser tab open. The anonymous credential is shown only once and lets you access the ballot.
              </div>
              <Link
                to={`/vote?election_id=${anon.electionId}&credential=${encodeURIComponent(anon.credential)}`}
                className="btn-primary mt-6 w-full"
              >
                Continue to ballot <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : loading ? (
            <div className="py-10 text-center">
              <RefreshCw className="mx-auto h-7 w-7 animate-spin text-brand-500" />
              <p className="mt-3 text-sm text-ink-500">Checking your accreditation link...</p>
            </div>
          ) : error ? (
            <div className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertCircle className="h-7 w-7" />
              </span>
              <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Accreditation failed</h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{error}</p>
              <p className="mt-3 text-xs text-ink-400">
                Links are single-use and expire. Ask the election team to resend a fresh voting link if needed.
              </p>
              <Link to="/public" className="btn-secondary mt-6">Public elections</Link>
            </div>
          ) : verified && credential ? (
            <div>
              <div className="text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                  <UserCheck className="h-7 w-7" />
                </span>
                <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Verify your accreditation</h1>
                <p className="mt-1.5 text-sm text-ink-500">Confirm your details before accessing the ballot.</p>
              </div>

              <div className="mt-6 space-y-3 rounded-2xl border border-ink-100 bg-ink-50/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Voter</p>
                    <p className="truncate text-sm font-semibold text-ink-900">{credential.voter?.full_name}</p>
                    <p className="truncate text-xs text-ink-500">{credential.voter?.email}</p>
                  </div>
                  <span className="badge-success shrink-0">Eligible</span>
                </div>
                <div className="border-t border-ink-200/70 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Election</p>
                  <p className="text-sm font-semibold text-ink-900">{credential.election?.name}</p>
                  <p className="mt-0.5 text-xs text-ink-500">{credential.election?.session}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-medium text-ink-600 ring-1 ring-inset ring-ink-200">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatDateRange(credential.election?.starts_at, credential.election?.ends_at)}
                    </span>
                    <span
                      className={
                        windowState === 'open'
                          ? 'badge-success'
                          : windowState === 'upcoming'
                            ? 'badge-warning'
                            : 'badge-neutral'
                      }
                    >
                      {windowText}
                    </span>
                  </div>
                </div>
              </div>

              <button onClick={useCredential} disabled={using} className="btn-primary mt-5 w-full">
                {using ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {using ? 'Verifying...' : 'Verify & access ballot'}
              </button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-400">
                Verifying uses this link once and issues an anonymous ballot credential. Only one accreditation per voter is allowed.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
