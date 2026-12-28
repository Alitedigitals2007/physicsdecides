import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function InviteAccept() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [invite, setInvite] = useState<any>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { refresh } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      setError('Missing invitation token');
      return;
    }
    api
      .get(`/auth?action=check-invite&token=${encodeURIComponent(token)}`)
      .then((d: any) => setInvite(d.invitation))
      .catch((err: any) => setError(err.data?.error || 'Invalid invitation'));
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth', { action: 'accept-invite', token, name, password });
      await refresh();
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.data?.error || 'Could not accept invitation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="bg-white p-8 rounded-xl border border-gray-200 shadow-sm max-w-md w-full">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Accept officer invitation</h2>
        {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded mb-4">{error}</p>}
        {invite ? (
          <>
            <p className="text-sm text-gray-600 mb-4">
              You were invited as <span className="font-medium">{invite.role.replace('_', ' ')}</span> for{' '}
              <span className="font-medium">{invite.email}</span>.
            </p>
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Full name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg disabled:opacity-70"
              >
                {loading ? 'Activating...' : 'Activate account'}
              </button>
            </form>
          </>
        ) : (
          !error && <p className="text-gray-600 text-sm">Checking invitation...</p>
        )}
        <div className="mt-6 text-center">
          <Link to="/login" className="text-sm text-brand-600 hover:underline">Back to login</Link>
        </div>
      </div>
    </div>
  );
}
