import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { UserPlus } from 'lucide-react';

export default function Officers() {
  const [data, setData] = useState<any>({ invitations: [], officers: [] });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('election_officer');
  const [electionId, setElectionId] = useState('');
  const [exerciseId, setExerciseId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = () => api.get('/officers').then((d: any) => setData(d)).catch(() => {});
  useEffect(() => { load(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const res: any = await api.post('/officers', {
        email,
        role,
        election_id: electionId || undefined,
        screening_exercise_id: exerciseId || undefined,
      });
      setMessage(res.emailSent ? `Invitation sent to ${email}` : `Invitation created. Share link: ${res.link}`);
      setEmail('');
      setElectionId('');
      setExerciseId('');
      await load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not invite officer');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Election &amp; Screening Officers</h1>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Invite Officer</h2>
        {message && <div className="text-sm text-green-700 bg-green-50 p-2 rounded mb-3 break-all">{message}</div>}
        {error && <div className="text-sm text-red-600 bg-red-50 p-2 rounded mb-3">{error}</div>}
        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
              <option value="election_officer">Election Officer</option>
              <option value="screening_officer">Screening Officer</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Election ID (optional)</label>
            <input value={electionId} onChange={(e) => setElectionId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Screening exercise ID (optional)</label>
            <input value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <button type="submit" disabled={loading} className="md:col-span-1 md:mt-6 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-70">
            <UserPlus size={16} className="inline mr-1" /> {loading ? 'Sending...' : 'Send invite'}
          </button>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Officers</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-200 text-left"><th className="px-3 py-2 text-gray-500">Name</th><th className="px-3 py-2 text-gray-500">Email</th><th className="px-3 py-2 text-gray-500">Role</th></tr></thead>
            <tbody>
              {(data.officers || []).map((o: any) => (
                <tr key={o.id} className="border-b border-gray-100">
                  <td className="px-3 py-2 font-medium text-gray-900">{o.name}</td>
                  <td className="px-3 py-2 text-gray-600">{o.email}</td>
                  <td className="px-3 py-2 text-gray-600">{o.role}</td>
                </tr>
              ))}
              {!data.officers?.length && <tr><td colSpan={3} className="px-3 py-6 text-center text-gray-500">No officers yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Pending Invitations</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-200 text-left"><th className="px-3 py-2 text-gray-500">Email</th><th className="px-3 py-2 text-gray-500">Role</th><th className="px-3 py-2 text-gray-500">Expires</th><th className="px-3 py-2 text-gray-500">Used</th></tr></thead>
            <tbody>
              {(data.invitations || []).map((i: any) => (
                <tr key={i.id} className="border-b border-gray-100">
                  <td className="px-3 py-2 text-gray-900">{i.email}</td>
                  <td className="px-3 py-2 text-gray-600">{i.role}</td>
                  <td className="px-3 py-2 text-gray-600">{new Date(i.expires_at).toLocaleString()}</td>
                  <td className="px-3 py-2 text-gray-600">{i.used_at ? 'Yes' : 'No'}</td>
                </tr>
              ))}
              {!data.invitations?.length && <tr><td colSpan={4} className="px-3 py-6 text-center text-gray-500">No invitations yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
