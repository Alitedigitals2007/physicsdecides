import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useState, useEffect } from 'react';
import { Users, Building, ClipboardList, ArrowLeft, ShieldCheck } from 'lucide-react';

const STATUSES = ['draft', 'registration', 'nomination', 'screening', 'campaign', 'accreditation', 'voting', 'tally', 'verification', 'certified', 'archived'];

export default function ElectionDetail() {
  const { id } = useParams();
  const [election, setElection] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('draft');
  const [isPublic, setIsPublic] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api
      .get(`/elections?id=${id}`)
      .then((d: any) => {
        setElection(d.election);
        setStatus(d.election?.status || 'draft');
        setIsPublic(Boolean(d.election?.is_public));
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Election not found');
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
  }, [id]);

  const saveSettings = async () => {
    setError('');
    setMessage('');
    try {
      await api.patch(`/elections?id=${id}`, { status, is_public: isPublic });
      setMessage('Election settings updated.');
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not update election');
    }
  };

  if (loading) return <div className="py-10 text-center text-gray-500">Loading election...</div>;
  if (!election) return <div className="py-10 text-center text-gray-500">{error || 'Election not found.'}</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <Link to="/elections" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
            <ArrowLeft size={16} /> Back to elections
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-2">{election.name}</h1>
          <p className="text-gray-600">{election.type} • {election.session}</p>
        </div>
        <div className="flex gap-2">
          <Link to={`/elections/${id}/positions`} className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 transition">Positions</Link>
          <Link to={`/elections/${id}/candidates`} className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 transition">Candidates</Link>
          <Link to={`/elections/${id}/voters`} className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 transition">Voters</Link>
        </div>
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[Building, Users, ClipboardList, ShieldCheck].map((Icon, i) => {
          const labels = ['Department', 'Voters', 'Positions', 'Status'];
          return (
            <div key={i} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-brand-100 flex items-center justify-center text-brand-600 mb-3">
                <Icon size={20} />
              </div>
              <p className="text-sm text-gray-500">{labels[i]}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{i === 3 ? election.status : '--'}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        <h2 className="font-semibold text-gray-900">Election Settings</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lifecycle status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 md:mb-2">
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} /> Publish on public site
          </label>
          <button onClick={saveSettings} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">Save Settings</button>
        </div>
        <p className="text-xs text-gray-500">Ballots can only be cast while status is "voting". Certified results become visible publicly after certification.</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Election Details</h2>
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="border-b border-gray-100 pb-2">
            <dt className="text-gray-500 text-xs uppercase tracking-wider">Status</dt>
            <dd className="text-gray-900 font-medium">{election.status}</dd>
          </div>
          <div className="border-b border-gray-100 pb-2">
            <dt className="text-gray-500 text-xs uppercase tracking-wider">Voting method</dt>
            <dd className="text-gray-900 font-medium">{election.voting_method}</dd>
          </div>
          <div className="border-b border-gray-100 pb-2">
            <dt className="text-gray-500 text-xs uppercase tracking-wider">Screening enabled</dt>
            <dd className="text-gray-900 font-medium">{election.screening_enabled ? 'Yes' : 'No'}</dd>
          </div>
          <div>
            <dt className="text-gray-500 text-xs uppercase tracking-wider">Description</dt>
            <dd className="text-gray-900 font-medium">{election.description || '—'}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
