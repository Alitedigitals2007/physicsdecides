import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { KeyRound, Loader2, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react';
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
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Account</p>
          <h1 className="page-title">Account Security</h1>
          <p className="page-subtitle">Add a second layer of protection to your administrator account.</p>
        </div>
      </div>

      {message && (
        <div className="animate-fade-up rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-ink-100 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-900 text-white">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="section-title">Two-factor authentication (TOTP)</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-500">
                Protect your account with a rotating 6-digit code from an authenticator app such as Google
                Authenticator, Authy, 1Password, or your password manager.
              </p>
            </div>
          </div>
          <span className={user?.mfa_enabled ? 'badge-success shrink-0' : 'badge-neutral shrink-0'}>
            {user?.mfa_enabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        <div className="p-5 sm:p-6">
          {!user?.mfa_enabled && !setup && (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 text-sm text-ink-600">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <p>You have not set up an authenticator app yet. Setup takes less than two minutes.</p>
              </div>
              <button onClick={beginSetup} disabled={busy} className="btn-primary shrink-0">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Set up authenticator
              </button>
            </div>
          )}

          {!user?.mfa_enabled && setup && (
            <div className="animate-fade-up space-y-5">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <div className="mx-auto w-fit rounded-2xl border border-ink-200 bg-white p-3 shadow-soft sm:mx-0">
                  <img src={setup.qr} alt="Authenticator QR code" className="h-44 w-44 rounded-lg" />
                </div>
                <div className="min-w-0 flex-1 space-y-3 text-sm">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">1</span>
                    <p className="text-ink-700">Scan the QR code with your authenticator app.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">2</span>
                    <p className="text-ink-700">Or enter this setup key manually:</p>
                  </div>
                  <div className="rounded-xl border border-ink-200 bg-ink-50 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Setup key</p>
                    <p className="mt-1 break-all font-mono text-sm font-semibold tracking-wide text-ink-900">
                      {setup.secret}
                    </p>
                  </div>
                  <p className="text-xs text-ink-400">
                    Your secret is stored on the server only after confirmation (not yet enabled).
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-ink-200 bg-ink-50/70 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label className="label">Verification code</label>
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="000000"
                      className="input bg-white font-mono text-center text-lg tracking-[0.4em] sm:text-left"
                    />
                    <p className="field-hint">Enter the 6-digit code shown in your authenticator app.</p>
                  </div>
                  <button onClick={enable} disabled={busy} className="btn-primary shrink-0">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                    Confirm &amp; enable
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSetup(null);
                  setCode('');
                  setError('');
                }}
                className="text-sm text-ink-500 transition hover:text-ink-800 hover:underline"
              >
                Cancel setup
              </button>
            </div>
          )}

          {user?.mfa_enabled && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-800">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <p>MFA is active. You will be asked for a 6-digit code whenever you sign in with your password.</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="label">Confirm password to disable</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="input"
                  />
                </div>
                <button
                  onClick={disable}
                  disabled={busy}
                  className="btn-danger shrink-0"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldOff className="h-4 w-4" />}
                  Disable MFA
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-ink-200/70 bg-white/70 p-4 text-xs leading-relaxed text-ink-500">
        Keep your authenticator device and setup key private. If you change phones, disable and re-enroll MFA
        from this page before losing access to your old device.
      </div>
    </div>
  );
}
