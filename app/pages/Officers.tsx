import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import {
  Check, Clock, Copy, Link2, Loader2, Mail, ShieldCheck, UserCheck, UserPlus, Users,
} from 'lucide-react';

const ROLE_LABELS: Record<string, string> = {
  election_officer: 'Election Officer',
  screening_officer: 'Screening Officer',
  platform_owner: 'Platform Owner',
};

function roleLabel(role?: string) {
  if (!role) return '—';
  return ROLE_LABELS[role] || role.replace(/_/g, ' ');
}

export default function Officers() {
  const [data, setData] = useState<any>({ invitations: [], officers: [] });
  const [elections, setElections] = useState<any[]>([]);
  const [exercises, setExercises] = useState<any[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('election_officer');
  const [electionId, setElectionId] = useState('');
  const [exerciseId, setExerciseId] = useState('');
  const [message, setMessage] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = () =>
    api
      .get('/officers')
      .then((d: any) => setData(d))
      .catch((err: any) => setError(err.data?.error || 'Could not load officers'));

  useEffect(() => {
    load();
    api.get('/elections').then((d: any) => setElections(d.elections || [])).catch(() => {});
    api.get('/screening').then((d: any) => setExercises(d.exercises || [])).catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    setInviteLink('');
    setCopied(false);
    try {
      const res: any = await api.post('/officers', {
        email,
        role,
        election_id: role === 'election_officer' && electionId ? electionId : undefined,
        screening_exercise_id: role === 'screening_officer' && exerciseId ? exerciseId : undefined,
      });
      setMessage(res.emailSent ? `Invitation sent to ${email}` : `Invitation created for ${email}. Email delivery is unavailable — share the link below.`);
      if (res.link) setInviteLink(res.link);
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

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy invite link. Select and copy it manually.');
    }
  };

  const contextLabel = (inv: any) => {
    if (inv.election_id) {
      const el = elections.find((e) => e.id === inv.election_id);
      return el?.name || 'Election';
    }
    if (inv.screening_exercise_id) {
      const ex = exercises.find((e) => e.id === inv.screening_exercise_id);
      return ex?.title || 'Screening exercise';
    }
    return 'All records';
  };

  const inviteStatus = (inv: any) => {
    if (inv.used_at) return { label: 'Accepted', tone: 'badge-success' };
    if (inv.expires_at && new Date(inv.expires_at).getTime() < Date.now()) {
      return { label: 'Expired', tone: 'badge-neutral' };
    }
    return { label: 'Pending', tone: 'badge-warning' };
  };

  const officers = data.officers || [];
  const invitations = data.invitations || [];
  const pendingCount = invitations.filter((i: any) => !i.used_at && new Date(i.expires_at).getTime() >= Date.now()).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Access control</p>
            <h1 className="page-title">Election &amp; Screening Officers</h1>
            <p className="page-subtitle">Invite officers, assign them to records, and review pending invitations.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="surface flex items-center gap-3 p-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Users className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs text-ink-500">Officers</p>
            <p className="font-display text-xl font-bold text-ink-900">{officers.length}</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 p-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Clock className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs text-ink-500">Pending invites</p>
            <p className="font-display text-xl font-bold text-ink-900">{pendingCount}</p>
          </div>
        </div>
      </div>

      <div className="surface animate-fade-up p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-brand-600" />
          <h2 className="section-title">Invite an officer</h2>
        </div>
        <p className="mt-1 text-sm text-ink-500">
          They will receive a secure acceptance link to create their account.
        </p>

        {message && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
            <div className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{message}</span>
            </div>
            {inviteLink && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 break-all rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs text-ink-700">
                  {inviteLink}
                </code>
                <button type="button" onClick={copyLink} className="btn-secondary btn-sm shrink-0">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
            )}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
        )}

        <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="md:col-span-2 lg:col-span-1">
            <label className="label">Email address</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="officer@physics.edu"
                className="input pl-10"
              />
            </div>
          </div>
          <div>
            <label className="label">Role</label>
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setElectionId('');
                setExerciseId('');
              }}
              className="input"
            >
              <option value="election_officer">Election Officer</option>
              <option value="screening_officer">Screening Officer</option>
            </select>
          </div>
          {role === 'election_officer' ? (
            <div>
              <label className="label">Election scope (optional)</label>
              <select value={electionId} onChange={(e) => setElectionId(e.target.value)} className="input">
                <option value="">All elections</option>
                {elections.map((el) => (
                  <option key={el.id} value={el.id}>{el.name}</option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="label">Screening scope (optional)</label>
              <select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className="input">
                <option value="">All screening exercises</option>
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>
            </div>
          )}
          <div className="flex items-end">
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              {loading ? 'Sending...' : 'Send invite'}
            </button>
          </div>
        </form>
      </div>

      <div className="surface animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-brand-600" />
            <h2 className="section-title">Officers</h2>
          </div>
          <span className="badge-neutral">{officers.length} total</span>
        </div>
        {officers.length === 0 ? (
          <div className="p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No officers have accepted invitations yet.</p>
          </div>
        ) : (
          <>
            <div className="hidden sm:block">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {officers.map((o: any) => (
                    <tr key={o.id}>
                      <td className="font-medium text-ink-900">{o.name || '—'}</td>
                      <td className="break-all">{o.email}</td>
                      <td>
                        <span className="badge-info">{roleLabel(o.role)}</span>
                      </td>
                      <td>
                        <span className={o.is_active === false ? 'badge-neutral' : 'badge-success'}>
                          {o.is_active === false ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-ink-100 sm:hidden">
              {officers.map((o: any) => (
                <div key={o.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-900">{o.name || '—'}</p>
                      <p className="break-all text-xs text-ink-500">{o.email}</p>
                    </div>
                    <span className={o.is_active === false ? 'badge-neutral shrink-0' : 'badge-success shrink-0'}>
                      {o.is_active === false ? 'Inactive' : 'Active'}
                    </span>
                  </div>
                  <span className="badge-info">{roleLabel(o.role)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="surface animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-brand-600" />
            <h2 className="section-title">Pending &amp; recent invitations</h2>
          </div>
          <span className="badge-neutral">{invitations.length} total</span>
        </div>
        {invitations.length === 0 ? (
          <div className="p-8 text-center">
            <Mail className="mx-auto h-8 w-8 text-ink-300" />
            <p className="mt-2 text-sm text-ink-500">No invitations yet.</p>
          </div>
        ) : (
          <>
            <div className="hidden sm:block">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Scope</th>
                    <th>Expires</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invitations.map((i: any) => {
                    const status = inviteStatus(i);
                    return (
                      <tr key={i.id}>
                        <td className="break-all font-medium text-ink-900">{i.email}</td>
                        <td>{roleLabel(i.role)}</td>
                        <td>{contextLabel(i)}</td>
                        <td className="whitespace-nowrap">{formatDateTime(i.expires_at)}</td>
                        <td>
                          <span className={status.tone}>{status.label}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-ink-100 sm:hidden">
              {invitations.map((i: any) => {
                const status = inviteStatus(i);
                return (
                  <div key={i.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="break-all text-sm font-semibold text-ink-900">{i.email}</p>
                      <span className={`${status.tone} shrink-0`}>{status.label}</span>
                    </div>
                    <p className="text-xs text-ink-600">
                      {roleLabel(i.role)} · {contextLabel(i)}
                    </p>
                    <p className="text-xs text-ink-400">Expires {formatDateTime(i.expires_at)}</p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
