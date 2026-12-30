import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { isElectionOver } from '../../lib/election-window';
import ElectionResults from './ElectionResults';
import {
  AlertCircle, AlertTriangle, Award, CheckCircle2, Copy, KeyRound, Lock,
  RefreshCw, ShieldCheck, Unlock, Users, Vote,
} from 'lucide-react';

interface IssuedShare {
  trustee_name: string;
  index: number;
  share: string;
}

interface ElectionTallyPanelProps {
  election: any;
  positions: any[];
  candidates: any[];
  isOwner: boolean;
  now: Date;
  registeredVoters?: number;
  accreditedVoters?: number;
  onElectionChange?: () => void;
}

export default function ElectionTallyPanel({
  election,
  positions,
  candidates,
  isOwner,
  now,
  registeredVoters,
  accreditedVoters,
  onElectionChange,
}: ElectionTallyPanelProps) {
  const electionId = String(election?.id || '');
  const ended = useMemo(() => isElectionOver(election, now), [election, now]);

  const [results, setResults] = useState<any[]>([]);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] = useState('');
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
  const resultsRef = useRef<HTMLDivElement | null>(null);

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

  const loadResults = useCallback(() => {
    if (!electionId) {
      setResults([]);
      return;
    }
    setResultsLoading(true);
    api
      .get(`/results?election_id=${electionId}`)
      .then((d: any) => {
        setResults(d.results || []);
        setResultsError('');
      })
      .catch((err: any) => {
        setResults([]);
        setResultsError(err.data?.error || 'Could not load results');
      })
      .finally(() => setResultsLoading(false));
  }, [electionId]);

  useEffect(() => {
    loadTally();
    setIssuedShares([]);
    setMessage('');
    setError('');
    setResultsError('');
  }, [loadTally]);

  useEffect(() => {
    if (ended) {
      loadResults();
    } else {
      setResults([]);
      setResultsError('');
    }
  }, [ended, loadResults]);

  const tally = async (action: string, extra: Record<string, any> = {}) => {
    setError('');
    setMessage('');
    if (!electionId) {
      setError('Election is required');
      return;
    }
    if (action === 'decrypt_tally' && !ended) {
      setError('Decryption is not available until after the election has ended.');
      return;
    }
    if (action === 'certify_results' && !ended) {
      setError('Results cannot be certified until after the election has ended.');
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
      onElectionChange?.();
      loadTally();
      if (ended || action === 'close_voting') loadResults();
      if (action === 'decrypt_tally') {
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 500);
      }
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

  const thresholdMet =
    !!tallyInfo.tally?.threshold &&
    tallyInfo.trustees.filter((t) => t.has_submitted).length >= tallyInfo.tally.threshold;
  const canCloseVoting = !['tally', 'verification', 'certified', 'archived'].includes(String(election?.status || ''));
  const decryptDisabled =
    Boolean(busy) || !ended || (tallyInfo.tally?.threshold ? !thresholdMet : false);
  const certifyDisabled = Boolean(busy) || !ended;

  return (
    <div className="space-y-6">
      {isOwner && (
        <div className="surface animate-fade-up space-y-5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-ink-900">Tally controls</h2>
              <p className="mt-0.5 text-sm text-ink-500">
                Provision trustee keys before voting, then decrypt and certify after the election ends.
              </p>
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

          {ended && !tallyInfo.tally && !election.ballot_public_key && (
            <div className="flex items-start gap-2.5 rounded-xl border border-ink-200 bg-ink-50/70 px-3.5 py-3 text-xs leading-relaxed text-ink-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" />
              <p>
                No tally session exists for this election. Clicking <strong>Decrypt tally</strong> will create a
                tally session automatically, then decrypt the {tallyInfo.ballotCount} ballot(s).
              </p>
            </div>
          )}

          {!ended && (
            <div className="flex items-start gap-2.5 rounded-xl border border-ink-200 bg-ink-50/70 px-3.5 py-3 text-xs leading-relaxed text-ink-600">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" />
              <p>
                Decryption, results, analysis and reports are locked until after the election has ended.
                Close voting or wait for the voting window to finish.
              </p>
            </div>
          )}

          {message && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {message}
            </div>
          )}
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {canCloseVoting && (
              <button
                onClick={() => tally('close_voting')}
                disabled={Boolean(busy)}
                className="btn-secondary"
              >
                {busy === 'close_voting' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                Close voting
              </button>
            )}
            <button
              onClick={() => tally('decrypt_tally')}
              disabled={decryptDisabled}
              title={!ended ? 'Available after the election ends' : undefined}
              className="btn-primary"
            >
              {busy === 'decrypt_tally' ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : !ended ? (
                <Lock className="h-4 w-4" />
              ) : (
                <Unlock className="h-4 w-4" />
              )}
              Decrypt tally
            </button>
            <button
              onClick={() => tally('certify_results')}
              disabled={certifyDisabled}
              title={!ended ? 'Available after the election ends' : undefined}
              className="btn-dark"
            >
              {busy === 'certify_results' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}
              Certify results
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-ink-100 bg-ink-50/60 p-4 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Registered voters</p>
              <p className="mt-1 text-sm font-semibold text-ink-900">{registeredVoters ?? '—'}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Accredited voters</p>
              <p className="mt-1 text-sm font-semibold text-emerald-700">{accreditedVoters ?? '—'}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Votes cast</p>
              <p className="mt-1 text-sm font-semibold text-ink-900">{tallyInfo.ballotCount}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Session</p>
              <p className="mt-1 text-sm font-semibold capitalize text-ink-900">{tallyInfo.tally?.status ?? 'none'}</p>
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

          {(!tallyInfo.tally || tallyInfo.tally.status === 'provisioned') && tallyInfo.ballotCount === 0 && !election.ballot_public_key && (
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
                  shares submitted. Decrypt Tally unlocks when the threshold is met and the election has ended.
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

      <div ref={resultsRef} className="scroll-mt-24 surface animate-fade-up overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-base font-bold text-ink-900">Election results</h2>
            <p className="mt-0.5 text-xs text-ink-500">
              Preliminary tallies appear right after decryption and become final once certified.
            </p>
          </div>
          <span className={ended ? 'badge-success' : 'badge-warning'}>
            {ended ? <CheckCircle2 className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {ended ? 'Unlocked' : 'Locked until election ends'}
          </span>
        </div>

        {!ended ? (
          <div className="p-8 text-center sm:p-10">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
              <Lock className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink-800">Results are locked</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">
              Decryption, preliminary results and certification become available here only after the election has ended.
            </p>
          </div>
        ) : resultsLoading ? (
          <div className="p-5 sm:p-6">
            <div className="h-36 animate-pulse rounded-xl bg-ink-100/60" />
          </div>
        ) : resultsError ? (
          <div className="p-8 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-red-400" />
            <p className="mt-2 text-sm text-red-600">{resultsError}</p>
          </div>
        ) : results.length ? (
          <div className="bg-ink-50/50 p-4 sm:p-6">
            <ElectionResults
              election={election}
              positions={positions}
              candidates={candidates}
              results={results}
              stats={{
                registeredVoters,
                accreditedVoters,
                ballotsCast: tallyInfo.ballotCount,
              }}
            />
          </div>
        ) : (
          <div className="p-10 text-center">
            <Award className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No results yet. Decrypt the tally to see results here.</p>
          </div>
        )}
      </div>
    </div>
  );
}
