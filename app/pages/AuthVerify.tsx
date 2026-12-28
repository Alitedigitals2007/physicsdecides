import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function AuthVerify() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [error, setError] = useState('');
  const { refresh } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      setError('Missing verification token');
      return;
    }
    api
      .get(`/auth?action=verify-magic-link&token=${encodeURIComponent(token)}`)
      .then(async () => {
        await refresh();
        navigate('/dashboard');
      })
      .catch((err: any) => setError(err.data?.error || 'Invalid or expired link'));
  }, [token, refresh, navigate]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="bg-white p-8 rounded-xl border border-gray-200 shadow-sm max-w-md w-full text-center">
        {error ? (
          <>
            <h2 className="text-lg font-bold text-red-600">Sign-in failed</h2>
            <p className="text-gray-600 text-sm mt-2">{error}</p>
            <Link to="/login" className="mt-4 inline-block text-brand-600 hover:underline">Back to login</Link>
          </>
        ) : (
          <p className="text-gray-600">Verifying your sign-in link...</p>
        )}
      </div>
    </div>
  );
}
