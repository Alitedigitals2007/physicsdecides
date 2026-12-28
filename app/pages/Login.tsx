import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, ShieldCheck } from 'lucide-react';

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
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gray-100">
      <div className="w-full max-w-md bg-white p-8 rounded-xl shadow border border-gray-200">
        <div className="text-center mb-8">
          <div className="w-12 h-12 bg-brand-600 rounded flex items-center justify-center mx-auto mb-4 text-white font-bold text-lg">E</div>
          <h2 className="text-2xl font-bold text-gray-900">Sign in to Electionary</h2>
          <p className="text-gray-600 text-sm mt-2">Physics Department Election System</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email address</label>
            <div className="flex items-center">
              <Mail className="w-5 h-5 text-gray-400 ml-3" />
              <input
                {...register('email', { required: true })}
                type="email"
                placeholder="name@physics.edu"
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition"
              />
            </div>
          </div>

          {mode === 'password' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <div className="flex items-center">
                <Lock className="w-5 h-5 text-gray-400 ml-3" />
                <input
                  {...register('password', { required: true })}
                  type="password"
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition"
                />
              </div>
            </div>
          )}

          {mode === 'password' && mfaRequired && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Authenticator code
              </label>
              <div className="flex items-center">
                <ShieldCheck className="w-5 h-5 text-gray-400 ml-3" />
                <input
                  {...register('mfa_code')}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="6-digit code"
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition tracking-widest font-mono"
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Two-factor authentication is enabled for this account.
              </p>
            </div>
          )}

          {error && <div className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded">{error}</div>}
          {sent && <div className="text-sm text-green-700 bg-green-50 px-3 py-2 rounded">If an account exists, a magic link has been sent to your email.</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg transition disabled:opacity-70"
          >
            {loading ? 'Signing in...' : mode === 'password' ? 'Sign in' : 'Send magic link'}
          </button>

          <div className="flex items-center justify-between text-sm">
            {!mfaRequired && (
              <button
                type="button"
                onClick={() => setMode(mode === 'password' ? 'magic' : 'password')}
                className={mode === 'password' ? 'text-brand-600 hover:underline' : 'text-gray-600 hover:underline'}
              >
                {mode === 'password' ? 'Use magic link instead' : 'Use password instead'}
              </button>
            )}
            {mode === 'magic' && (
              <p className="text-gray-500">If an account exists, a magic link will be sent.</p>
            )}
          </div>

          <p className="text-center text-xs text-gray-500 mt-6">
            <Link to="/public" className="text-brand-600 hover:underline">View public elections</Link>
            <br />Physics Department • Secure election management
          </p>
        </form>
      </div>
    </div>
  );
}
