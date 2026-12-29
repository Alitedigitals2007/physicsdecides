import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import {
  ArrowLeft, ShieldCheck, Copy, KeyRound, AlertTriangle, CheckCircle2,
  RefreshCw, Vote, Lock, Unlock, Award, AlertCircle, Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getVotingWindowState } from '../../lib/election-window';
import { useNow } from '../lib/useNow';

interface IssuedShare {
  trustee_name: string;
  index: number;
  share: string;
}

export default function Results() {
  const { user } = useAuth();
  const isOwner = user?.role === 'platform_owner';
  const [results, setResults] = useState<any[]>([]);
  const [elections, setElections] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [electionId, setElectionId] = useState('');
  const [tallyInfo, setTallyInfo] = useState<{
    tally: any | null;
    trustees: any[];
    ballotCount: number;
  }>({ tally: null, trustees: [], ballotCount: 0 });
  const [trusteesInput, setTrusteesInput] = useState('');
  const [threshold, setThreshold] = useState(2);
  const [issuedShares, setIssuedShares] = useState<IssuedShare[]>([]);
  const [shareTrustee, setShareTrustee] = useState('');
  const [keyShare, setKeyShare] = useState('');
  const [copied, setCopied] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const now = useNow(1000);

  const load = useCallback(() => {
    api
      .get('/results')
      .then((d: any) => {
        setResults(d.results || []);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load results');
        setLoading(false);
      });
    api
      .get('/elections')
      .then((d: any) => setElections(d.elections || []))
      .catch(() => {});
    api
      .get('/positions')
      .then((d: any) => setPositions(d.positions || []))
      .catch(() => {});
    api
      .get('/candidates')
      .then((d: any) => setCandidates(d.candidates || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loadTally = useCallback(() => {
    if (!electionId) {
      setTallyInfo({ tally: null, trustees: [], ballotCount: 0 });
      return;
    }
    api
      .get(`/tally?election_id=${electionId}`)
      .then((d: any) => {
        setTallyInfo({
          tally: d.tally || null,
          trustees: d.trustees || [],
          ballotCount: d.ballotCount || 0,
        });
        const pending = (d.trustees || []).find((t: any) => !t.has_submitted);
        setShareTrustee(pending?.trustee_name || '');
      })
      .catch(() => setTallyInfo({ tally: null, trustees: [], ballotCount: 0 }));
  }, [electionId]);

  useEffect(() => {
    loadTally();
    setIssuedShares([]);
  }, [loadTally]);

  const tally = async (action: string, extra: Record<string, any> = {}) => {
    setError('');
    setMessage('');
    if (!electionId) {
      setError('Select an election first');
      return;
    }
    if (action === 'close_voting' && !window.confirm('Close voting for this election? Voters will no longer be able to submit ballots.')) {
      return;
    }
    if (action === 'certify_results' && !window.confirm('Certify these results? Certified results are finalised for the election.')) {
      return;
    }
    setBusy(action);
    try {
      const res: any = await api.post('/tally', { action, election_id: electionId, ...extra });
      if (action === 'open_voting') {
        setIssuedShares(res.trustees || []);
        setMessage(
          `Voting opened. Ballots are encrypted to the new election key. Key shares were generated for ${res.trustees?.length ?? 0} trustee(s); threshold ${res.threshold}.`
        );
      } else if (action === 'decrypt_tally') {
        setMessage(
          `Tally decrypted from ${res.ballotCount} ballot(s)${res.failedDecryptions ? ` (${res.failedDecryptions} failed)` : ''}.`
        );
      } else if (action === 'close_voting') {
        setMessage('Voting closed and tally session updated.');
      } else if (action === 'submit_key_share') {
        setMessage(`Key share accepted for ${res.trustee?.trustee_name}.`);
        setKeyShare('');
      } else if (action === 'certify_results') {
        setMessage(`Results certified (${res.certified?.length ?? 0} rows).`);
      } else {
        setMessage('Done.');
      }
      load();
      loadTally();
    } catch (err: any) {
      setError(err.data?.error || 'Tally action failed');
    } finally {
      setBusy('');
    }
  };

  const openVoting = () => {
    const names = trusteesInput
      .split('\n')
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length < 2) {
      setError('Enter at least two trustee names (one per line)');
      return;
    }
    if (Number(threshold) < 2 || Number(threshold) > names.length) {
      setError(`Threshold must be between 2 and ${names.length}`);
      return;
    }
    tally('open_voting', { trustees: names, threshold: Number(threshold) });
  };

  const copyShare = async (item: IssuedShare) => {
    const text = `${item.trustee_name}: ${item.share}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(item.trustee_name);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      setCopied('');
    }
  };

  const electionName = (id: string) => elections.find((e) => e.id === id)?.name ?? id;
  const positionName = (id?: string | null) => (id ? positions.find((p) => p.id === id)?.name ?? id : '—');
  const candidateName = (id?: string | null) => (id ? candidates.find((c) => c.id === id)?.full_name ?? id : null);
  const selectedElection = elections.find((e) => e.id === electionId);
  const votingStillOpen =
    !!selectedElection &&
    (getVotingWindowState(selectedElection, now) === 'open' ||
      getVotingWindowState(selectedElection, now) === 'upcoming');
  const thresholdMet =
    !!tallyInfo.tally?.threshold &&
    tallyInfo.trustees.filter((t) => t.has_submitted).length >= tallyInfo.tally.threshold;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/dashboard" className="link inline-flex items-center gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>
        <h1 className="page-title mt-2">Results &amp; Certification</h1>
        <p className="page-subtitle">
          {isOwner
            ? 'Open voting, manage trustee key shares, decrypt the encrypted tally and certify departmental results.'
            : 'View certified election results.'}
        </p>
      </div>

      {message && (
        <div className="animate-fade-up flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {isOwner && (
        <div className="surface animate-fade-up space-y-5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-ink-900">Tally controls</h2>
              <p className="mt-0.5 text-sm text-ink-500">Run the certification workflow for a selected election.</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Ballots are encrypted to a per-election X25519 key whose private key is Shamir-split among trustees.
              Decryption requires at least the threshold of key shares. This is a custom protocol and must be
              independently reviewed before a real departmental election.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-1">
              <label className="label">Election</label>
              <select value={electionId} onChange={(e) => setElectionId(e.target.value)} className="input">
                <option value="">Select election...</option>
                {elections.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.status})</option>
                ))}
              </select>
            </div>
            {selectedElection && (
              <div className="flex flex-wrap items-end gap-2 md:col-span-2">
                <button
                  onClick={() => tally('close_voting')}
                  disabled={Boolean(busy)}
                  className="btn-secondary"
                >
                  {busy === 'close_voting' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  Close voting
                </button>
                <button
                  onClick={() => tally('decrypt_tally')}
                  disabled={Boolean(busy) || (tallyInfo.tally?.threshold ? !thresholdMet : false) || votingStillOpen}
                  className="btn-primary"
                >
                  {busy === 'decrypt_tally' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
                  Decrypt tally
                </button>
                <button
                  onClick={() => tally('certify_results')}
                  disabled={Boolean(busy)}
                  className="btn-dark"
                >
                  {busy === 'certify_results' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}
                  Certify results
                </button>
              </div>
            )}
          </div>

          {electionId && (
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-ink-100 bg-ink-50/60 p-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Session</p>
                <p className="mt-1 text-sm font-semibold capitalize text-ink-900">{tallyInfo.tally?.status ?? 'none'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Ballots cast</p>
                <p className="mt-1 text-sm font-semibold text-ink-900">{tallyInfo.ballotCount}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Threshold</p>
                <p className="mt-1 text-sm font-semibold text-ink-900">{tallyInfo.tally?.threshold ?? '—'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Shares submitted</p>
                <p className="mt-1 text-sm font-semibold text-ink-900">
                  {tallyInfo.trustees.filter((t) => t.has_submitted).length} / {tallyInfo.trustees.length}
                </p>
              </div>
            </div>
          )}

          {selectedElection && (!tallyInfo.tally || tallyInfo.tally.status === 'provisioned') && tallyInfo.ballotCount === 0 && !selectedElection.ballot_public_key && (
            <div className="space-y-4 border-t border-ink-100 pt-5">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink-900">
                <KeyRound className="h-4 w-4 text-brand-600" /> Open voting &amp; provision trustee key shares
              </h3>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="md:col-span-2">
                  <label className="label">Trustee names (one per line)</label>
                  <textarea
                    value={trusteesInput}
                    onChange={(e) => setTrusteesInput(e.target.value)}
                    rows={4}
                    placeholder={'Dr. A. Mensah\nDr. B. Owusu\nProf. C. Asante'}
                    className="input"
                  />
                  <p className="field-hint">
                    {trusteesInput.split('\n').filter((n) => n.trim()).length} trustee(s) entered. At least two are required.
                  </p>
                </div>
                <div>
                  <label className="label">Threshold (shares needed)</label>
                  <input
                    type="number"
                    min={2}
                    max={Math.max(2, trusteesInput.split('\n').filter((n) => n.trim()).length)}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="input"
                  />
                  <button
                    onClick={openVoting}
                    disabled={Boolean(busy)}
                    className="btn-primary mt-3 w-full"
                  >
                    {busy === 'open_voting' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Vote className="h-4 w-4" />}
                    Open voting &amp; generate keys
                  </button>
                </div>
              </div>
            </div>
          )}

          {tallyInfo.trustees.length > 0 && tallyInfo.tally?.threshold && (
            <div className="space-y-4 border-t border-ink-100 pt-5">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink-900">
                <Users className="h-4 w-4 text-brand-600" /> Submit trustee key shares
              </h3>
              <div className="grid items-end gap-3 md:grid-cols-4">
                <div>
                  <label className="label">Trustee</label>
                  <select
                    value={shareTrustee}
                    onChange={(e) => setShareTrustee(e.target.value)}
                    className="input"
                  >
                    <option value="">Select trustee...</option>
                    {tallyInfo.trustees.map((t) => (
                      <option key={t.id} value={t.trustee_name}>
                        {t.trustee_name} {t.has_submitted ? '(submitted)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="label">Key share</label>
                  <input
                    value={keyShare}
                    onChange={(e) => setKeyShare(e.target.value)}
                    placeholder="index:hex"
                    className="input font-mono text-sm"
                  />
                </div>
                <div>
                  <button
                    onClick={() => tally('submit_key_share', { trustee_name: shareTrustee, key_share: keyShare })}
                    disabled={Boolean(busy) || !shareTrustee || !keyShare || tallyInfo.tally?.status === 'decrypted'}
                    className="btn-secondary w-full"
                  >
                    {busy === 'submit_key_share' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                    Submit key share
                  </button>
                </div>
              </div>
              {!thresholdMet && tallyInfo.tally?.status !== 'decrypted' && (
                <p className="rounded-xl border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-xs text-ink-500">
                  {tallyInfo.trustees.filter((t) => t.has_submitted).length} of {tallyInfo.tally.threshold} required
                  shares submitted. Decrypt Tally unlocks when the threshold is met.
                </p>
              )}
            </div>
          )}

          {issuedShares.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5">
              <h3 className="font-display text-sm font-bold text-amber-900">
                Distribute these key shares now — they will not be shown again
              </h3>
              <p className="text-xs leading-relaxed text-amber-800">
                Only a hash of each share is stored. Give each share to its trustee over a secure channel.
                Losing more than {issuedShares.length - (tallyInfo.tally?.threshold ?? 2)} shares makes the tally undecryptable.
              </p>
              <ul className="space-y-2">
                {issuedShares.map((item) => (
                  <li key={item.index} className="flex items-start gap-2 rounded-xl border border-amber-200 bg-white p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink-900">
                        {item.trustee_name} <span className="text-xs font-normal text-ink-500">(share {item.index})</span>
                      </p>
                      <p className="mt-1 break-all font-mono text-xs text-ink-700">{item.share}</p>
                    </div>
                    <button
                      onClick={() => copyShare(item)}
                      className="btn-secondary btn-sm shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" /> {copied === item.trustee_name ? 'Copied' : 'Copy'}
                    </button>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => setIssuedShares([])}
                className="text-xs font-medium text-amber-900 underline hover:no-underline"
              >
                I have distributed and saved the shares
              </button>
            </div>
          )}
        </div>
      )}

      <div className="surface animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-base font-bold text-ink-900">Certified results</h2>
            <p className="mt-0.5 text-xs text-ink-500">Published tallies across elections.</p>
          </div>
          <span className="badge-neutral">{results.length}</span>
        </div>

        {loading ? (
          <div className="p-5 sm:p-6">
            <div className="h-36 animate-pulse rounded-xl bg-ink-100/60" />
          </div>
        ) : results.length ? (
          <>
            <div className="hidden p-5 sm:p-6 md:block">
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Election</th>
                      <th>Position</th>
                      <th>Candidate</th>
                      <th>Total votes</th>
                      <th>%</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r) => (
                      <tr key={r.id}>
                        <td className="font-semibold text-ink-900">{electionName(r.election_id)}</td>
                        <td>{positionName(r.position_id)}</td>
                        <td>{candidateName(r.candidate_id) ?? '—'}</td>
                        <td>{r.total_votes}</td>
                        <td>{r.percentage}%</td>
                        <td><span className="badge-info capitalize">{r.state}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="space-y-3 p-4 md:hidden">
              {results.map((r) => (
                <div key={r.id} className="mobile-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-900">{electionName(r.election_id)}</p>
                      <p className="mt-0.5 text-xs text-ink-500">{positionName(r.position_id)}</p>
                      {candidateName(r.candidate_id) && (
                        <p className="mt-1 text-sm font-medium text-ink-800">{candidateName(r.candidate_id)}</p>
                      )}
                    </div>
                    <span className="badge-info shrink-0 capitalize">{r.state}</span>
                  </div>
                  <div className="mt-3 flex items-center gap-4 border-t border-ink-100 pt-3 text-sm">
                    <div>
                      <p className="text-[11px] font-medium text-ink-400">Votes</p>
                      <p className="font-semibold text-ink-900">{r.total_votes}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-ink-400">Share</p>
                      <p className="font-semibold text-ink-900">{r.percentage}%</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="p-10 text-center">
            <Award className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No certified results yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
