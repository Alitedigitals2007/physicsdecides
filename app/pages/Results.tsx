import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { ArrowLeft, ShieldCheck, Copy, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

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
  const selectedElection = elections.find((e) => e.id === electionId);
  const thresholdMet =
    !!tallyInfo.tally?.threshold &&
    tallyInfo.trustees.filter((t) => t.has_submitted).length >= tallyInfo.tally.threshold;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Link to="/dashboard" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">Results &amp; Certification</h1>
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      {isOwner && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <ShieldCheck size={18} className="text-brand-600" /> Tally Controls
          </h2>
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 p-2 rounded">
            Ballots are encrypted to a per-election X25519 key whose private key is Shamir-split among trustees.
            Decryption requires at least the threshold of key shares. This is a custom protocol and must be
            independently reviewed before a real departmental election.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Election</label>
              <select value={electionId} onChange={(e) => setElectionId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
                <option value="">Select election...</option>
                {elections.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.status})</option>
                ))}
              </select>
            </div>
            {selectedElection && (
              <div className="md:col-span-2 flex items-end gap-2 flex-wrap">
                <button onClick={() => tally('close_voting')} className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg">Close Voting</button>
                <button onClick={() => tally('decrypt_tally')} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">Decrypt Tally</button>
                <button onClick={() => tally('certify_results')} className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg">Certify Results</button>
              </div>
            )}
          </div>

          {electionId && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm bg-gray-50 border border-gray-200 rounded-lg p-3">
              <div>
                <p className="text-gray-500 text-xs">Session</p>
                <p className="font-medium text-gray-900">{tallyInfo.tally?.status ?? 'none'}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Ballots cast</p>
                <p className="font-medium text-gray-900">{tallyInfo.ballotCount}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Threshold</p>
                <p className="font-medium text-gray-900">{tallyInfo.tally?.threshold ?? '—'}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">Shares submitted</p>
                <p className="font-medium text-gray-900">
                  {tallyInfo.trustees.filter((t) => t.has_submitted).length} / {tallyInfo.trustees.length}
                </p>
              </div>
            </div>
          )}

          {selectedElection && (!tallyInfo.tally || tallyInfo.tally.status === 'provisioned') && tallyInfo.ballotCount === 0 && !selectedElection.ballot_public_key && (
            <div className="border-t border-gray-100 pt-4 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                <KeyRound size={16} className="text-brand-600" /> Open voting &amp; provision trustee key shares
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Trustee names (one per line)</label>
                  <textarea
                    value={trusteesInput}
                    onChange={(e) => setTrusteesInput(e.target.value)}
                    rows={3}
                    placeholder={'Dr. A. Mensah\nDr. B. Owusu\nProf. C. Asante'}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Threshold</label>
                  <input
                    type="number"
                    min={2}
                    max={Math.max(2, trusteesInput.split('\n').filter((n) => n.trim()).length)}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  <button
                    onClick={openVoting}
                    className="mt-3 w-full px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg"
                  >
                    Open Voting &amp; Generate Keys
                  </button>
                </div>
              </div>
            </div>
          )}

          {tallyInfo.trustees.length > 0 && tallyInfo.tally?.threshold && (
            <div className="border-t border-gray-100 pt-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Trustee</label>
                  <select
                    value={shareTrustee}
                    onChange={(e) => setShareTrustee(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Key share</label>
                  <input
                    value={keyShare}
                    onChange={(e) => setKeyShare(e.target.value)}
                    placeholder="index:hex"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500 font-mono text-sm"
                  />
                </div>
                <div>
                  <button
                    onClick={() => tally('submit_key_share', { trustee_name: shareTrustee, key_share: keyShare })}
                    disabled={!shareTrustee || !keyShare || tallyInfo.tally?.status === 'decrypted'}
                    className="w-full px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg disabled:opacity-50"
                  >
                    Submit Key Share
                  </button>
                </div>
              </div>
              {!thresholdMet && tallyInfo.tally?.status !== 'decrypted' && (
                <p className="text-xs text-gray-500">
                  {tallyInfo.trustees.filter((t) => t.has_submitted).length} of {tallyInfo.tally.threshold} required
                  shares submitted. Decrypt Tally unlocks when the threshold is met.
                </p>
              )}
            </div>
          )}

          {issuedShares.length > 0 && (
            <div className="border border-amber-300 bg-amber-50 rounded-lg p-4 space-y-2">
              <h3 className="text-sm font-semibold text-amber-900">
                Distribute these key shares now — they will not be shown again
              </h3>
              <p className="text-xs text-amber-800">
                Only a hash of each share is stored. Give each share to its trustee over a secure channel.
                Losing more than {issuedShares.length - (tallyInfo.tally?.threshold ?? 2)} shares makes the tally undecryptable.
              </p>
              <ul className="space-y-2">
                {issuedShares.map((item) => (
                  <li key={item.index} className="flex items-start gap-2 bg-white border border-amber-200 rounded p-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900">
                        {item.trustee_name} <span className="text-xs text-gray-500">(share {item.index})</span>
                      </p>
                      <p className="font-mono text-xs text-gray-700 break-all">{item.share}</p>
                    </div>
                    <button
                      onClick={() => copyShare(item)}
                      className="text-xs px-2 py-1 border border-gray-300 rounded hover:bg-gray-50 flex items-center gap-1 shrink-0"
                    >
                      <Copy size={12} /> {copied === item.trustee_name ? 'Copied' : 'Copy'}
                    </button>
                  </li>
                ))}
              </ul>
              <button onClick={() => setIssuedShares([])} className="text-xs text-amber-900 underline">
                I have distributed and saved the shares
              </button>
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left">
                <th className="px-4 py-3 text-gray-500 font-medium">Election</th>
                <th className="px-4 py-3 text-gray-500 font-medium">Position</th>
                <th className="px-4 py-3 text-gray-500 font-medium">Total votes</th>
                <th className="px-4 py-3 text-gray-500 font-medium">%</th>
                <th className="px-4 py-3 text-gray-500 font-medium">State</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading...</td></tr>
              ) : results.length ? (
                results.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-gray-900 font-medium">{electionName(r.election_id)}</td>
                    <td className="px-4 py-3 text-gray-600">{r.position_id || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{r.total_votes}</td>
                    <td className="px-4 py-3 text-gray-600">{r.percentage}%</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 rounded text-xs font-medium bg-brand-100 text-brand-700">{r.state}</span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No results found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
