import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import {
  Users, ClipboardList, ArrowLeft, ShieldCheck, CheckCircle2, Circle, Clock3,
  Image as ImageIcon, UserCheck, Settings2, ExternalLink, Timer, CalendarClock, Save, Trash2, Copy, Check,
  Award, BellRing, Mail, X, Loader2, Plus,
} from 'lucide-react';
import { describeElectionTimer, toDateTimeLocalValue, localInputToIso, formatDateRange } from '../lib/schedule';
import { useNow } from '../lib/useNow';
import { useAuth } from '../context/AuthContext';
import ElectionTallyPanel from '../components/ElectionTallyPanel';
import ElectionReportsPanel from '../components/ElectionReportsPanel';

const STATUSES = ['draft', 'registration', 'nomination', 'screening', 'campaign', 'accreditation', 'voting', 'tally', 'verification', 'certified', 'archived'];

const STATUS_STYLES: Record<string, string> = {
  draft: 'badge-neutral',
  registration: 'badge-info',
  nomination: 'badge-info',
  screening: 'badge-warning',
  campaign: 'badge-info',
  accreditation: 'badge-warning',
  voting: 'badge-success',
  tally: 'badge-warning',
  verification: 'badge-warning',
  certified: 'badge-success',
  archived: 'badge-neutral',
};

export default function ElectionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const isOwner = user?.role === 'platform_owner';
  const [election, setElection] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('draft');
  const [isPublic, setIsPublic] = useState(false);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [positions, setPositions] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [counts, setCounts] = useState({ positions: 0, candidates: 0, voters: 0, accredited: 0 });
  const [liveStats, setLiveStats] = useState<any>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedPublic, setCopiedPublic] = useState(false);
  const [voterComplaintForm, setVoterComplaintForm] = useState<any>(null);
  const now = useNow(1000);

  const load = useCallback(() => {
    if (!id) return;
    Promise.all([
      api.get(`/elections?id=${id}`),
      api.get(`/positions?election_id=${id}`).catch(() => ({ positions: [] })),
      api.get(`/candidates?election_id=${id}`).catch(() => ({ candidates: [] })),
      api.get(`/voters?election_id=${id}`).catch(() => ({ voters: [] })),
      api.get(`/dashboard?election_id=${id}`).catch(() => null),
    ])
      .then(([electionRes, positionsRes, candidatesRes, votersRes, dashboardRes]: any[]) => {
        const el = electionRes.election;
        setElection(el);
        setStatus(el?.status || 'draft');
        setIsPublic(Boolean(el?.is_public));
        setStartsAt(toDateTimeLocalValue(el?.starts_at));
        setEndsAt(toDateTimeLocalValue(el?.ends_at));
        const positionList = positionsRes.positions || [];
        const candidateList = candidatesRes.candidates || [];
        const voterList = votersRes.voters || [];
        setPositions(positionList);
        setCandidates(candidateList);
        setCounts({
          positions: positionList.length,
          candidates: candidateList.length,
          voters: voterList.length,
          accredited: voterList.filter((v: any) => v.is_accredited).length,
        });
        const liveList = (dashboardRes && dashboardRes.live) || [];
        setLiveStats(liveList.find((e: any) => e.id === id) || null);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Election not found');
        setLoading(false);
      });
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const saveSettings = async () => {
    setError('');
    setMessage('');
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      setError('End time must be after start time');
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/elections?id=${id}`, {
        status,
        is_public: isPublic,
        starts_at: localInputToIso(startsAt),
        ends_at: localInputToIso(endsAt),
      });
      setMessage('Election settings updated.');
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not update election');
    } finally {
      setSaving(false);
    }
  };

  const deleteElection = async () => {
    if (!id) return;
    if (!window.confirm(`Delete this election and all of its positions, candidates, voters and results? This cannot be undone.`)) return;
    try {
      await api.del(`/elections?id=${id}`);
      setMessage('Election deleted.');
      navigate('/elections');
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete election');
    }
  };

  const copyPublicLink = async () => {
    const url = election.is_public ? `${window.location.origin}/public/${election.id}` : '';
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPublic(true);
      setTimeout(() => setCopiedPublic(false), 1800);
    } catch {
      setError('Could not copy link. Select and copy it manually.');
    }
  };

  const copyComplaintsLink = async () => {
    const url = `${window.location.origin}/public/complaints?election_id=${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy link. Select and copy it manually.');
    }
  };

  const timer = useMemo(() => (election ? describeElectionTimer(election, now) : null), [election, now]);

  const progress = useMemo(() => {
    if (!election?.starts_at || !election?.ends_at) return 0;
    const start = new Date(election.starts_at).getTime();
    const end = new Date(election.ends_at).getTime();
    if (now.getTime() <= start) return 0;
    if (now.getTime() >= end) return 100;
    return Math.round(((now.getTime() - start) / (end - start)) * 100);
  }, [election, now]);

  const openCount = positions.length ? 0 : 0;
  const setupSteps = [
    {
      title: 'Positions',
      description: counts.positions ? `${counts.positions} position${counts.positions === 1 ? '' : 's'} configured` : 'Add the posts voters will fill',
      count: counts.positions,
      href: `/elections/${id}/positions`,
      icon: ClipboardList,
      cta: counts.positions ? 'Manage positions' : 'Add first position',
    },
    {
      title: 'Candidates',
      description: counts.candidates ? `${counts.candidates} candidate${counts.candidates === 1 ? '' : 's'} added with profiles` : 'Add candidates per position with photos',
      count: counts.candidates,
      href: `/elections/${id}/candidates`,
      icon: ImageIcon,
      cta: counts.candidates ? 'Manage candidates' : 'Add candidates',
    },
    {
      title: 'Voters & accreditation',
      description: counts.voters ? `${counts.voters} voters • ${counts.accredited} accredited` : 'Bulk add voters and send accreditation links',
      count: counts.voters,
      href: `/elections/${id}/voters`,
      icon: UserCheck,
      cta: counts.voters ? 'Manage voters' : 'Add voters',
    },
    {
      title: 'Complaints & appeals',
      description: 'Review and respond to election complaints and appeals',
      count: 0,
      href: `/complaints?election_id=${id}`,
      icon: BellRing,
      cta: 'Manage complaints',
    },
  ];

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-ink-200" />
        <div className="surface h-48 animate-pulse bg-ink-100/60" />
      </div>
    );
  }
  if (!election) {
    return (
      <div className="surface p-10 text-center">
        <p className="text-ink-600">{error || 'Election not found.'}</p>
        <Link to="/elections" className="link mt-3 inline-block">Back to elections</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="election-page-noprint flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link to="/elections" className="link inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" /> All elections
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="page-title">{election.name}</h1>
            <span className={`${STATUS_STYLES[election.status] || 'badge-neutral'} capitalize`}>
              <ShieldCheck className="h-3 w-3" /> {election.status}
            </span>
          </div>
          <p className="page-subtitle">{election.type} • {election.session}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/elections/${id}/candidates`} className="btn-secondary btn-sm">
            <Users className="h-3.5 w-3.5" /> Candidates
          </Link>
          <Link to={`/elections/${id}/voters`} className="btn-primary btn-sm">
            <UserCheck className="h-3.5 w-3.5" /> Voters
          </Link>
          <button
            onClick={deleteElection}
            className="btn-danger btn-sm"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete election
          </button>
        </div>
      </div>

      {message && (
        <div className="election-page-noprint animate-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="election-page-noprint animate-fade-up rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Timer + live dashboard side by side */}
      <div className="election-page-noprint grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <div className="surface animate-fade-up relative overflow-hidden p-5 sm:p-6 lg:col-span-2">
          <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">
                <Timer className="h-4 w-4" /> Election timer
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-4">
                <div>
                  <p className="text-xs font-medium text-ink-500">{timer?.label}</p>
                  <p className={`font-display text-3xl font-extrabold tracking-tight sm:text-4xl ${
                    timer?.state === 'open' ? 'text-emerald-600' : timer?.state === 'upcoming' ? 'text-brand-600' : 'text-ink-700'
                  }`}>
                    {timer?.countdown || '—'}
                  </p>
                </div>
                <div className="pb-1 text-sm text-ink-500">
                  <p className="flex items-center gap-1.5"><CalendarClock className="h-4 w-4" /> {formatDateRange(election.starts_at, election.ends_at)}</p>
                </div>
              </div>
              <div className="mt-4 h-2 w-full max-w-xl overflow-hidden rounded-full bg-ink-100">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    timer?.state === 'ended' ? 'bg-ink-400' : 'bg-gradient-to-r from-brand-500 to-cyan-400'
                  }`}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-ink-500">
                {election.status === 'voting'
                  ? timer?.state === 'open'
                    ? 'Voting is open now. Ballots are accepted until the end time.'
                    : timer?.state === 'upcoming'
                      ? 'Status is voting, but ballots unlock when the start time is reached.'
                      : 'The voting window has ended and ballots are closed.'
                  : 'Set status to "voting" for the timer to open the ballot.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
              <MiniStat label="Positions" value={counts.positions} />
              <MiniStat label="Candidates" value={counts.candidates} />
              <MiniStat label="Voters" value={counts.voters} />
              <MiniStat label="Accredited" value={counts.accredited} tone="emerald" />
            </div>
          </div>
        </div>

        {/* Live turnout dashboard strip */}
        {liveStats && (
          <div className="surface animate-fade-up overflow-hidden p-5 sm:p-6">
            <div className="flex items-center gap-2 mb-3">
              <BellRing className="h-4 w-4 text-brand-600" />
              <h2 className="font-display text-base font-bold text-ink-900">Live turnout</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <MiniStat label="Registered" value={liveStats.registered ?? 0} />
              <MiniStat label="Accredited" value={liveStats.accredited ?? 0} tone="emerald" />
              <MiniStat label="Voted" value={liveStats.voted ?? 0} tone="brand" />
              <MiniStat label="Yet to vote" value={liveStats.yetToVote ?? 0} tone="amber" />
              <MiniStat label="Turnout %" value={liveStats.turnoutPercent ?? 0} tone="blue" />
            </div>
            <p className="mt-3 text-xs text-ink-500">
              Updates automatically while voting is open. <Link to={`/elections/${id}`} className="link ml-1">Refresh</Link>.
            </p>
          </div>
        )}

        {/* Voter complaint submission section */}
        {voterComplaintForm && (
          <div className="election-page-noprint surface animate-fade-up p-5 sm:p-6">
            <div className="flex items-center gap-2 mb-3">
              <Mail className="h-4 w-4 text-brand-600" />
              <h2 className="font-display text-sm font-bold text-ink-900">Submit complaint</h2>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              setError('');
              try {
                await api.post('/voter-complaints', {
                  election_id: id,
                  email: voterComplaintForm.email,
                  credential: voterComplaintForm.credential,
                  title: voterComplaintForm.title,
                  description: voterComplaintForm.description,
                  category: voterComplaintForm.category,
                  name: voterComplaintForm.name,
                });
                
                setMessage('Complaint submitted successfully!');
                setVoterComplaintForm(null);
              } catch (err: any) {
                setError(err.data?.error || 'Could not submit complaint');
              } finally {
                setSaving(false);
              }
            }}>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                <div className="md:col-span-2">
                  <label className="label">Email (optional)</label>
                  <input
                    type="email"
                    value={voterComplaintForm.email || ''}
                    onChange={(e) => setVoterComplaintForm({ ...voterComplaintForm, email: e.target.value })}
                    className="input"
                    placeholder="officer@physics.edu"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="label">Credential (optional)</label>
                  <input
                    type="text"
                    value={voterComplaintForm.credential || ''}
                    onChange={(e) => setVoterComplaintForm({ ...voterComplaintForm, credential: e.target.value })}
                    className="input"
                    placeholder="token-hash"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="label">Name</label>
                  <input
                    type="text"
                    value={voterComplaintForm.name || ''}
                    onChange={(e) => setVoterComplaintForm({ ...voterComplaintForm, name: e.target.value })}
                    className="input"
                    placeholder="Your name"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="label">Title</label>
                  <input
                    type="text"
                    value={voterComplaintForm.title || ''}
                    onChange={(e) => setVoterComplaintForm({ ...voterComplaintForm, title: e.target.value })}
                    className="input"
                    placeholder="Brief summary"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="label">Description</label>
                  <textarea
                    value={voterComplaintForm.description || ''}
                    onChange={(e) => setVoterComplaintForm({ ...voterComplaintForm, description: e.target.value })}
                    className="input"
                    placeholder="Describe the issue clearly"
                    rows={3}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="label">Category</label>
                  <select
                    value={voterComplaintForm.category || 'general'}
                    onChange={(e) => setVoterComplaintForm({ ...voterComplaintForm, category: e.target.value })}
                    className="input"
                  >
                    <option value="general">General</option>
                    <option value="eligibility">Eligibility</option>
                    <option value="voting">Voting</option>
                    <option value="screening">Screening</option>
                    <option value="conduct">Conduct</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {saving ? 'Submitting...' : 'Submit complaint'}
                </button>
                <button type="button" onClick={() => setVoterComplaintForm(null)} className="btn-secondary btn-sm">
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
              {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
            </form>
          </div>
        )}
      </div>

      <div className="election-page-noprint">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="section-title">Setup checklist</h2>
            <p className="text-sm text-ink-500">Everything for this election, without typing raw IDs.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {setupSteps.map((step, index) => {
            const done = step.count > 0;
            return (
              <Link
                key={step.title}
                to={step.href}
                className="surface surface-hover group animate-fade-up flex flex-col p-5"
                style={{ animationDelay: `${index * 70}ms` }}
              >
                <div className="flex items-start justify-between">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${done ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-50 text-brand-600'}`}>
                    <step.icon className="h-5 w-5" />
                  </div>
                  {done ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <Circle className="h-5 w-5 text-ink-300" />
                  )}
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-ink-900">{step.title}</h3>
                <p className="mt-1 flex-1 text-sm text-ink-500">{step.description}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 group-hover:gap-2.5 transition-all">
                  {step.cta} <ExternalLink className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="election-page-noprint grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="surface p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Mail className="h-4 w-4 text-brand-600" />
              <h3 className="font-display text-sm font-bold text-ink-900">Voter complaint link</h3>
            </div>
            <p className="mt-1 text-sm text-ink-500">Share this link so voters can view public complaints and appeals for this election.</p>
            <div className="mt-3 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs text-ink-600 font-mono">
                {`${window.location.origin}/public/complaints?election_id=${id}`}
              </code>
              <button type="button" onClick={copyComplaintsLink} className="btn-secondary btn-sm shrink-0">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVoterComplaintForm({ title: '', description: '', category: 'general', email: '', name: '', credential: '' })}
            className="btn-primary btn-sm mt-4 w-full"
          >
            <Plus className="h-3.5 w-3.5" /> File a complaint for this election
          </button>
        </div>
        <div className="surface p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-2">
            <Mail className="h-4 w-4 text-brand-600" />
            <h3 className="font-display text-sm font-bold text-ink-900">Public appeals list</h3>
          </div>
          <p className="mt-1 text-sm text-ink-500">Voters can also track appeal outcomes on the public appeals page.</p>
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs text-ink-600 font-mono">
              {`${window.location.origin}/public/appeals`}
            </code>
            <button type="button" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/public/appeals`)} className="btn-secondary btn-sm shrink-0">
              <Copy className="h-3.5 w-3.5" /> Copy link
            </button>
          </div>
          <Link to={`/complaints?election_id=${id}`} className="btn-secondary btn-sm mt-4 w-full flex items-center justify-center gap-1.5">
            <BellRing className="h-3.5 w-3.5" /> Manage complaints (admin)
          </Link>
        </div>
      </div>

      <div className="election-page-noprint">
        <ElectionTallyPanel
          election={election}
          positions={positions}
          candidates={candidates}
          isOwner={isOwner}
          now={now}
          registeredVoters={counts.voters}
          accreditedVoters={counts.accredited}
          onElectionChange={load}
        />
      </div>

      <ElectionReportsPanel election={election} now={now} />

      <div className="election-page-noprint grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="surface p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-brand-600" />
            <h2 className="section-title">Election settings</h2>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Lifecycle status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="input">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                ))}
              </select>
              <p className="field-hint">Ballots can only be cast while status is "voting".</p>
            </div>
            <div>
              <label className="label">Visibility</label>
              <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3 rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm shadow-sm transition hover:border-brand-200">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20"
                />
                <span className="font-medium text-ink-700">Publish on public site</span>
              </label>
              <p className="field-hint">Certified results become visible publicly after certification.</p>
            </div>
            <div>
              <label className="label">Voting starts</label>
              <input value={startsAt} onChange={(e) => setStartsAt(e.target.value)} type="datetime-local" className="input" />
            </div>
            <div>
              <label className="label">Voting ends</label>
              <input value={endsAt} onChange={(e) => setEndsAt(e.target.value)} type="datetime-local" className="input" />
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button onClick={saveSettings} disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save settings'}
            </button>
          </div>
        </div>

        <div className="surface p-5 sm:p-6">
          <h2 className="section-title">Election details</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3 border-b border-ink-100 pb-3">
              <dt className="text-ink-500">Voting method</dt>
              <dd className="text-right font-medium capitalize text-ink-900">{election.voting_method.replace(/_/g, ' ')}</dd>
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-ink-100 pb-3">
              <dt className="text-ink-500">Screening enabled</dt>
              <dd className="font-medium text-ink-900">{election.screening_enabled ? 'Yes' : 'No'}</dd>
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-ink-100 pb-3">
              <dt className="text-ink-500">Public page</dt>
              <dd>
                {election.is_public ? (
                  <div>
                    <div className="flex items-center gap-2">
                      <code className="min-w-0 break-all rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs text-ink-700 font-mono">
                        {`${window.location.origin}/public/${election.id}`}
                      </code>
                      <button type="button" onClick={copyPublicLink} className="btn-secondary btn-sm shrink-0">
                        {copiedPublic ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedPublic ? 'Copied' : 'Copy link'}
                      </button>
                    </div>
                    <p className="field-hint">Share this standalone link; the public page is not listed in the app navigation.</p>
                  </div>
                ) : (
                  <span className="text-ink-400">Not published</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-500">Description</dt>
              <dd className="mt-1 leading-relaxed text-ink-800">{election.description || '—'}</dd>
            </div>
          </dl>
          <Link to={`/elections/${id}/positions`} className="btn-secondary mt-5 w-full">
            <ClipboardList className="h-4 w-4" /> Open positions & candidates
          </Link>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value, tone = 'brand' }: { label: string; value: number; tone?: 'brand' | 'emerald' | 'blue' | 'amber' }) {
  const toneClasses: Record<string, string> = {
    brand: 'border-ink-100 bg-ink-50/70',
    emerald: 'border-emerald-100 bg-emerald-50/70',
    blue: 'border-blue-100 bg-blue-50/70',
    amber: 'border-amber-100 bg-amber-50/70',
  };
  return (
    <div className={`rounded-2xl border p-3.5 ${toneClasses[tone] || toneClasses.brand}`}>
      <p className="font-display text-2xl font-bold text-ink-900">{value}</p>
      <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-ink-500">{label}</p>
    </div>
  );
}