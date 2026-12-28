import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { CheckCircle2, AlertCircle } from 'lucide-react';

interface Position {
  id: string;
  name: string;
  description?: string;
  max_selections?: number | null;
  allow_abstention: boolean;
}
interface Candidate {
  id: string;
  full_name: string;
  position_id: string;
}

export default function Vote() {
  const [params] = useSearchParams();
  const electionId = params.get('election_id') || '';
  const credential = params.get('credential') || '';
  const [data, setData] = useState<{ election: { id: string; name: string }; positions: Position[]; candidates: Candidate[] } | null>(null);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [abstain, setAbstain] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState('');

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
    setSubmitting(true);
    try {
      const res: any = await api.post('/ballot', { election_id: electionId, credential, selections: payload });
      setReceipt(res?.receipt || '');
      setSubmitted(true);
    } catch (err: any) {
      setError(err.data?.error || 'Could not submit ballot');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p className="text-center text-gray-500 py-12">Loading ballot...</p>;

  if (submitted) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="bg-white p-8 rounded-xl border border-gray-200 shadow-sm max-w-md w-full text-center">
          <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900">Ballot submitted</h2>
          <p className="text-gray-600 text-sm mt-2">Your vote has been recorded anonymously and cannot be traced back to you.</p>
          {receipt && (
            <div className="mt-4 text-left bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Your receipt code</p>
              <p className="font-mono text-sm text-gray-900 break-all mt-1">{receipt}</p>
              <p className="text-xs text-gray-500 mt-2">
                Keep this code to confirm your ballot was recorded. It does not reveal your vote.
              </p>
            </div>
          )}
          <div className="mt-6 flex justify-center gap-4 text-sm font-medium">
            {receipt && (
              <Link
                to={`/verify?election_id=${encodeURIComponent(electionId)}&receipt=${encodeURIComponent(receipt)}`}
                className="text-brand-600 hover:underline"
              >
                Verify receipt
              </Link>
            )}
            <Link to="/public" className="text-brand-600 hover:underline">Public elections</Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="bg-white p-8 rounded-xl border border-gray-200 shadow-sm max-w-md w-full text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900">Ballot unavailable</h2>
          <p className="text-gray-600 text-sm mt-2">{error || 'Invalid ballot link'}</p>
          <Link to="/public" className="mt-6 inline-block text-brand-600 hover:underline font-medium">Public elections</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{data.election.name}</h1>
        <p className="text-gray-600 text-sm">Select your preferred candidate(s) for each position.</p>
      </div>

      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      {data.positions.map((p) => {
        const pCandidates = data.candidates.filter((c) => c.position_id === p.id);
        const max = p.max_selections ?? 1;
        const chosen = selections[p.id] || [];
        return (
          <div key={p.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-semibold text-gray-900">{p.name}</h2>
                {p.description && <p className="text-sm text-gray-500">{p.description}</p>}
              </div>
              {max > 1 && <span className="text-xs text-gray-500">Choose up to {max}</span>}
            </div>
            <div className="mt-3 space-y-2">
              {pCandidates.map((c) => (
                <label key={c.id} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${chosen.includes(c.id) ? 'border-brand-500 bg-brand-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                  <input
                    type={max > 1 ? 'checkbox' : 'radio'}
                    name={`position-${p.id}`}
                    checked={chosen.includes(c.id)}
                    disabled={!!abstain[p.id]}
                    onChange={() => toggle(p, c.id)}
                  />
                  <span className="text-gray-900">{c.full_name}</span>
                </label>
              ))}
              {!pCandidates.length && <p className="text-sm text-gray-500">No candidates for this position.</p>}
              {p.allow_abstention && (
                <label className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={!!abstain[p.id]}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAbstain((a) => ({ ...a, [p.id]: checked }));
                      if (checked) setSelections((prev) => ({ ...prev, [p.id]: [] }));
                    }}
                  />
                  <span className="text-gray-700">Abstain</span>
                </label>
              )}
            </div>
          </div>
        );
      })}

      <button
        onClick={submit}
        disabled={submitting}
        className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-lg transition disabled:opacity-70"
      >
        {submitting ? 'Submitting...' : 'Submit Ballot'}
      </button>
    </div>
  );
}
