import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Lock, Mail, ShieldCheck, UserPlus } from 'lucide-react';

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

  const roleLabel = invite?.role ? String(invite.role).replace(/_/g, ' ') : '';

  return (
    <div className="relative isolate flex min-h-[60vh] items-center justify-center py-8">
      <div className="pointer-events-none absolute -left-20 top-10 -z-10 h-64 w-64 rounded-full bg-brand-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 -z-10 h-52 w-52 rounded-full bg-accent-400/20 blur-3xl" />

      <div className="surface animate-fade-up w-full max-w-md overflow-hidden">
        <div className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-800 to-ink-950 px-6 py-6 text-white sm:px-8">
          <div className="grid-glow pointer-events-none absolute inset-0 opacity-50" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-200">Electionary</p>
              <h1 className="font-display text-xl font-bold">Accept officer invitation</h1>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {invite ? (
            <>
              <div className="mb-5 rounded-xl border border-brand-100 bg-brand-50/60 p-3.5 text-sm text-ink-700">
                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span>You were invited as</span>
                  <span className="badge-info capitalize">{roleLabel}</span>
                  <span>for</span>
                </p>
                <p className="mt-1 break-all font-semibold text-ink-900">{invite.email}</p>
              </div>

              <form onSubmit={submit} className="space-y-4">
                <div>
                  <label className="label">Full name</label>
                  <div className="relative">
                    <UserPlus className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      autoComplete="name"
                      placeholder="e.g. Dr. Ama Mensah"
                      className="input pl-10"
                    />
                  </div>
                </div>
                <div>
                  <label className="label">Password</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={8}
                      required
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      className="input pl-10"
                    />
                  </div>
                  <p className="field-hint">Use at least 8 characters. You can enable two-factor authentication after signing in.</p>
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading ? 'Activating...' : 'Activate account'}
                </button>
              </form>
            </>
          ) : (
            !error && (
              <div className="py-6 text-center">
                <Mail className="mx-auto h-6 w-6 animate-pulse text-brand-400" />
                <p className="mt-3 text-sm text-ink-500">Checking invitation...</p>
              </div>
            )
          )}

          <div className="mt-6 text-center">
            <Link to="/login" className="link inline-flex items-center gap-1.5 text-sm">
              <ArrowLeft className="h-4 w-4" /> Back to login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
