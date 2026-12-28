import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ShieldCheck, ShieldOff, KeyRound } from 'lucide-react';
import QRCode from 'qrcode';

export default function Security() {
  const { user, refresh } = useAuth();
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const beginSetup = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const res: any = await api.post('/auth', { action: 'mfa-setup' });
      const qr = await QRCode.toDataURL(res.uri, { width: 220, margin: 1 });
      setSetup({ secret: res.secret, uri: res.uri, qr });
    } catch (err: any) {
      setError(err.data?.error || 'Could not start MFA setup');
    } finally {
      setBusy(false);
    }
  };

  const enable = async () => {
    setError('');
    setMessage('');
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter a 6-digit code from your authenticator app');
      return;
    }
    setBusy(true);
    try {
      await api.post('/auth', { action: 'mfa-enable', code: code.trim() });
      await refresh();
      setSetup(null);
      setCode('');
      setMessage('Two-factor authentication enabled.');
    } catch (err: any) {
      setError(err.data?.error || 'Could not enable MFA');
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setError('');
    setMessage('');
    if (!password) {
      setError('Enter your password to disable MFA');
      return;
    }
    setBusy(true);
    try {
      await api.post('/auth', { action: 'mfa-disable', password });
      await refresh();
      setPassword('');
      setMessage('Two-factor authentication disabled.');
    } catch (err: any) {
      setError(err.data?.error || 'Could not disable MFA');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Account Security</h1>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <ShieldCheck size={18} className="text-brand-600" /> Two-factor authentication (TOTP)
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Protect your account with a 6-digit code from an authenticator app such as Google
              Authenticator, Authy, 1Password, or your password manager.
            </p>
          </div>
          <span className={`px-2.5 py-1 rounded text-xs font-medium shrink-0 ${user?.mfa_enabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
            {user?.mfa_enabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        {!user?.mfa_enabled && !setup && (
          <button
            onClick={beginSetup}
            disabled={busy}
            className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-60 flex items-center gap-2"
          >
            <KeyRound size={16} /> Set up authenticator
          </button>
        )}

        {!user?.mfa_enabled && setup && (
          <div className="border-t border-gray-100 pt-4 space-y-4">
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <img src={setup.qr} alt="Authenticator QR code" className="border border-gray-200 rounded-lg" />
              <div className="space-y-2 text-sm flex-1">
                <p className="text-gray-700">Scan this QR code with your authenticator app.</p>
                <p className="text-gray-500 text-xs">Or enter this secret manually:</p>
                <p className="font-mono text-xs bg-gray-50 border border-gray-200 rounded p-2 break-all">
                  {setup.secret}
                </p>
                <p className="text-xs text-gray-500">
                  Your secret is stored on the server only after confirmation (not yet enabled).
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Verification code</label>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit code"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500 font-mono tracking-widest"
                />
              </div>
              <button
                onClick={enable}
                disabled={busy}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-60"
              >
                Confirm &amp; enable
              </button>
            </div>
          </div>
        )}

        {user?.mfa_enabled && (
          <div className="border-t border-gray-100 pt-4 space-y-3">
            <p className="text-sm text-gray-600">
              MFA is active. To disable it, confirm your password.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <button
                onClick={disable}
                disabled={busy}
                className="px-4 py-2 bg-white border border-red-300 text-red-700 hover:bg-red-50 text-sm font-medium rounded-lg disabled:opacity-60 flex items-center gap-2"
              >
                <ShieldOff size={16} /> Disable MFA
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
