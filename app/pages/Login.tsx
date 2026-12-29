import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, ShieldCheck, ArrowRight, Sparkles, Vote } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [mode, setMode] = useState<'password' | 'magic'>('password');
  const [mfaRequired, setMfaRequired] = useState(false);
  const { register, handleSubmit } = useForm<{ email: string; password?: string; mfa_code?: string }>();

  const onSubmit = async (data: { email: string; password?: string; mfa_code?: string }) => {
    setLoading(true);
    setError('');
    try {
      if (mode === 'password') {
        if (mfaRequired && !data.mfa_code?.trim()) {
          setError('Enter the 6-digit code from your authenticator app');
          return;
        }
        await login(data.email, data.password!, data.mfa_code?.trim());
      } else {
        await api.post('/auth', { action: 'magic-link', email: data.email });
        setSent(true);
      }
    } catch (err: any) {
      if (err.data?.mfaRequired) {
        setMfaRequired(true);
      }
      setError(err.data?.error || err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-ink-200 bg-white shadow-lift lg:grid-cols-[0.95fr_1.05fr]">
        <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-950 via-brand-800 to-ink-950 p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="grid-glow pointer-events-none absolute inset-0 opacity-60" />
          <div className="pointer-events-none absolute -right-16 top-16 h-56 w-56 animate-float-slow rounded-full bg-accent-500/25 blur-3xl" />
          <div className="relative">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-lg font-bold backdrop-blur">E</div>
            <h1 className="mt-8 font-display text-3xl font-bold leading-tight">
              Secure elections for the Physics Department.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-brand-100/90">
              Manage candidates, accredit voters in bulk, enforce voting windows, and certify results with trustee key shares.
            </p>
          </div>
          <div className="relative space-y-3 text-sm text-brand-100/90">
            {['Anonymous encrypted ballots', 'Bulk accreditation links', 'Structured screening & scoring'].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10">
                  <Sparkles className="h-3.5 w-3.5 text-accent-400" />
                </span>
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 sm:p-10">
          <div className="mb-7 text-center lg:text-left">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-800 text-lg font-bold text-white shadow-glow lg:hidden">E</div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-ink-900">Welcome back</h2>
            <p className="mt-1.5 text-sm text-ink-500">Sign in to Electionary to manage your elections.</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="label">Email address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <input
                  {...register('email', { required: true })}
                  type="email"
                  autoComplete="email"
                  placeholder="name@physics.edu"
                  className="input pl-10"
                />
              </div>
            </div>

            {mode === 'password' && (
              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                  <input
                    {...register('password', { required: true })}
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="input pl-10"
                  />
                </div>
              </div>
            )}

            {mode === 'password' && mfaRequired && (
              <div className="animate-fade-up">
                <label className="label">Authenticator code</label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                  <input
                    {...register('mfa_code')}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="6-digit code"
                    className="input pl-10 font-mono tracking-[0.3em]"
                  />
                </div>
                <p className="field-hint">Two-factor authentication is enabled for this account.</p>
              </div>
            )}

            {error && (
              <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}
            {sent && (
              <div className="animate-fade-up rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
                If an account exists, a magic link has been sent to your email.
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? 'Signing in...' : mode === 'password' ? 'Sign in' : 'Send magic link'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              {!mfaRequired && (
                <button
                  type="button"
                  onClick={() => setMode(mode === 'password' ? 'magic' : 'password')}
                  className="link"
                >
                  {mode === 'password' ? 'Use magic link instead' : 'Use password instead'}
                </button>
              )}
              <Link to="/public" className="link inline-flex items-center gap-1.5">
                <Vote className="h-4 w-4" /> Public elections
              </Link>
            </div>

            <p className="pt-2 text-center text-xs text-ink-400">
              Physics Department • Secure election management
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
