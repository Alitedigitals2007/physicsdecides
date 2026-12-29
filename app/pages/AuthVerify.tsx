import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';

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
    <div className="relative isolate flex min-h-[60vh] items-center justify-center py-8">
      <div className="pointer-events-none absolute -left-20 top-10 -z-10 h-64 w-64 rounded-full bg-brand-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 -z-10 h-52 w-52 rounded-full bg-accent-400/20 blur-3xl" />

      <div className="surface animate-fade-up w-full max-w-md p-7 text-center sm:p-9">
        {error ? (
          <>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <ShieldAlert className="h-7 w-7" />
            </span>
            <h1 className="page-title mt-5 text-2xl">Sign-in failed</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-500">{error}</p>
            <Link to="/login" className="btn-primary mt-6 w-full">
              <ArrowLeft className="h-4 w-4" /> Back to login
            </Link>
            <p className="mt-4 text-xs text-ink-400">
              Sign-in links expire quickly. Request a fresh one from the login page.
            </p>
          </>
        ) : (
          <>
            <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <ShieldCheck className="h-7 w-7" />
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-soft">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
              </span>
            </span>
            <h1 className="page-title mt-5 text-2xl">Verifying your link</h1>
            <p className="mt-2 text-sm text-ink-500">
              Hold tight while we securely activate your session and take you to the dashboard.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
