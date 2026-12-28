import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { ArrowLeft, Users } from 'lucide-react';

export default function PublicElection() {
  const { id } = useParams();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/public?election_id=${id}`)
      .then((d: any) => setData(d))
      .catch((err: any) => setError(err.data?.error || 'Election not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p className="text-gray-500">Loading...</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <p className="text-red-600">{error || 'Election not found'}</p>
        <Link to="/public" className="text-brand-600 hover:underline">Back to public elections</Link>
      </div>
    );
  }

  const { election, positions, candidates, results } = data;

  return (
    <div className="space-y-6">
      <Link to="/public" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
        <ArrowLeft size={16} /> All public elections
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{election.name}</h1>
        <p className="text-gray-600">{election.type} • {election.session}</p>
        <span className="mt-2 inline-block px-2 py-1 bg-brand-100 text-brand-700 text-xs font-medium rounded">{election.status}</span>
        {election.description && <p className="text-gray-700 mt-3 max-w-2xl">{election.description}</p>}
      </div>

      {positions.map((p: any) => {
        const pCandidates = candidates.filter((c: any) => c.position_id === p.id);
        return (
          <div key={p.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
            <h2 className="font-semibold text-gray-900">{p.name}</h2>
            {p.description && <p className="text-sm text-gray-500">{p.description}</p>}
            <div className="mt-3 space-y-3">
              {pCandidates.length ? (
                pCandidates.map((c: any) => (
                  <div key={c.id} className="flex gap-3 items-start border-t border-gray-100 pt-3">
                    {c.photo_url && <img src={c.photo_url} alt={c.full_name} className="w-14 h-14 rounded object-cover" />}
                    <div>
                      <p className="font-medium text-gray-900">{c.full_name}</p>
                      {c.biography && <p className="text-sm text-gray-600">{c.biography}</p>}
                      {c.manifesto && <p className="text-sm text-gray-600 mt-1">{c.manifesto}</p>}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-gray-500">No approved candidates yet.</p>
              )}
            </div>
            {results.length > 0 && (
              <div className="mt-4 border-t border-gray-200 pt-3">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Results</h3>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-gray-500"><th className="py-1">Candidate</th><th>Votes</th><th>%</th></tr></thead>
                  <tbody>
                    {results.filter((r: any) => r.position_id === p.id).map((r: any) => {
                      const c = candidates.find((x: any) => x.id === r.candidate_id);
                      return (
                        <tr key={r.candidate_id} className="border-t border-gray-100">
                          <td className="py-1">{c?.full_name ?? 'Unknown'}</td>
                          <td>{r.total_votes}</td>
                          <td>{r.percentage}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
      {!positions.length && <p className="text-gray-500">No positions published yet.</p>}
    </div>
  );
}
