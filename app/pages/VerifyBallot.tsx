import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import {
  CheckCircle2, AlertCircle, Search, ArrowLeft, ShieldCheck, RefreshCw, Lock,
} from 'lucide-react';

export default function VerifyBallot() {
  const [params] = useSearchParams();
  const [electionId, setElectionId] = useState(params.get('election_id') || '');
  const [receipt, setReceipt] = useState(params.get('receipt') || '');
  const [elections, setElections] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .get('/public')
      .then((d: any) => setElections(d.elections || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (params.get('election_id') && params.get('receipt')) {
      verify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async () => {
    setError('');
    setResult(null);
    if (!electionId || !receipt.trim()) {
      setError('Select an election and enter your receipt code.');
      return;
    }
    setLoading(true);
    try {
      const data: any = await api.get(
        `/verify-ballot?election_id=${encodeURIComponent(electionId)}&receipt=${encodeURIComponent(receipt.trim())}`
      );
      setResult(data);
    } catch (err: any) {
      setError(err.data?.error || 'Could not verify receipt');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative isolate mx-auto max-w-lg py-4 sm:py-8">
      <div className="pointer-events-none absolute -left-24 top-0 -z-10 h-64 w-64 rounded-full bg-brand-200/40 blur-3xl" />
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Link to="/public" className="link inline-flex items-center gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Public elections
        </Link>
        <h1 className="page-title text-xl sm:text-2xl">Verify Ballot Receipt</h1>
      </div>

      <div className="surface animate-fade-up p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <p className="text-sm leading-relaxed text-ink-600">
            Enter the receipt code shown after submitting your ballot. This confirms the ballot was recorded
            and shows whether the tally has been decrypted. It does not reveal your vote.
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className="label">Election</label>
            <select value={electionId} onChange={(e) => setElectionId(e.target.value)} className="input">
              <option value="">Select election...</option>
              {elections.map((e: any) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Receipt code</label>
            <input
              value={receipt}
              onChange={(e) => setReceipt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') verify();
              }}
              placeholder="Paste your receipt code..."
              className="input font-mono text-sm"
            />
          </div>
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
          )}
          <button onClick={verify} disabled={loading} className="btn-primary w-full">
            {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {loading ? 'Verifying...' : 'Verify receipt'}
          </button>
        </div>
      </div>

      {result && (
        <div
          className={`animate-fade-up mt-4 rounded-2xl border p-5 sm:p-6 ${
            result.verified
              ? 'border-emerald-200 bg-emerald-50/80'
              : 'border-amber-200 bg-amber-50/80'
          }`}
        >
          {result.verified ? (
            <div className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-ink-900">Ballot receipt verified</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">
                  A ballot was accepted for this election on {formatDateTime(result.recorded_at)}.
                </p>
                <p className="mt-1 text-sm text-ink-600">
                  Tally status: <span className="font-semibold text-ink-800">{result.tally_status}</span>
                  {result.tally_decrypted ? ' (tally decrypted)' : ' (votes not yet decrypted)'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertCircle className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-ink-900">Receipt not found</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">
                  No ballot was recorded with this receipt for the selected election. Check the code and election.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-5 flex items-start justify-center gap-2 text-center text-xs text-ink-400">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Receipt verification only checks ballot acceptance and tally status; it never exposes vote choices.
      </div>
    </div>
  );
}
