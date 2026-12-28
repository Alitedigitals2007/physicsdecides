import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { CheckCircle2, AlertCircle, Search, ArrowLeft } from 'lucide-react';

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
    <div className="max-w-lg mx-auto space-y-6 py-6">
      <div className="flex items-center justify-between">
        <Link to="/public" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
          <ArrowLeft size={16} /> Public elections
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">Verify Ballot Receipt</h1>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        <p className="text-sm text-gray-600">
          Enter the receipt code shown after submitting your ballot. This confirms the ballot was
          recorded and shows whether the tally has been decrypted. It does not reveal your vote.
        </p>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Election</label>
          <select
            value={electionId}
            onChange={(e) => setElectionId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">Select election...</option>
            {elections.map((e: any) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Receipt code</label>
          <input
            value={receipt}
            onChange={(e) => setReceipt(e.target.value)}
            placeholder="e.g. 9f2c..."
            className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500 font-mono text-sm"
          />
        </div>
        {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}
        <button
          onClick={verify}
          disabled={loading}
          className="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg flex items-center justify-center gap-2 disabled:opacity-70"
        >
          <Search size={16} /> {loading ? 'Verifying...' : 'Verify receipt'}
        </button>
      </div>

      {result && (
        <div className={`rounded-xl border p-5 ${result.verified ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
          {result.verified ? (
            <div className="flex gap-3">
              <CheckCircle2 className="text-green-600 shrink-0" size={22} />
              <div>
                <h2 className="font-semibold text-gray-900">Ballot receipt verified</h2>
                <p className="text-sm text-gray-600 mt-1">
                  A ballot was accepted for this election on{' '}
                  {result.recorded_at ? new Date(result.recorded_at).toLocaleString() : 'record'}.
                </p>
                <p className="text-sm text-gray-600 mt-1">
                  Tally status: <span className="font-medium">{result.tally_status}</span>
                  {result.tally_decrypted
                    ? ' (tally decrypted)'
                    : ' (votes not yet decrypted)'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex gap-3">
              <AlertCircle className="text-amber-600 shrink-0" size={22} />
              <div>
                <h2 className="font-semibold text-gray-900">Receipt not found</h2>
                <p className="text-sm text-gray-600 mt-1">
                  No ballot was recorded with this receipt for the selected election. Check the code
                  and election.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
