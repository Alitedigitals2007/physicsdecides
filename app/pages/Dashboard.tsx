import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import { useAuth } from '../context/AuthContext';
import {
  Building2, Users, ClipboardList, ShieldAlert, FileText, ArrowRight, Plus,
  Activity, CalendarClock, CheckCircle2, Archive, Vote, ShieldCheck,
  UserPlus, Mail, MessageSquare, Gavel,
} from 'lucide-react';

function statusTone(status: string) {
  switch (status) {
    case 'published':
    case 'certified':
      return 'badge-success';
    case 'voting':
    case 'active':
      return 'badge-info';
    case 'archived':
      return 'badge-neutral';
    case 'tally':
    case 'verification':
      return 'badge-warning';
    default:
      return 'badge-neutral';
  }
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<any>(null);
  const [elections, setElections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = () => {
    api
      .get('/dashboard')
      .then((d: any) => setStats(d))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
    if (user && user.role !== 'screening_officer') {
      api
        .get('/elections')
        .then((d: any) => setElections(d.elections || []))
        .catch(() => {});
    }
  };

  useEffect(() => {
    refresh();
    intervalRef.current = setInterval(refresh, 15000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [user]);

  const isOwner = user?.role === 'platform_owner';

  if (user?.role === 'screening_officer') {
    const s = stats?.screening;
    return (
      <div className="space-y-6">
        <div>
          <p className="text-sm font-medium text-brand-600">Screening officer</p>
          <h1 className="page-title mt-0.5">Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</h1>
          <p className="page-subtitle">Your screening queue and open exercises at a glance.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Assigned exercises" value={s?.exercises} icon={FileText} tone="brand" />
          <StatCard label="In progress" value={s?.inProgress} icon={ClipboardList} tone="amber" />
          <StatCard label="Applicants" value={s?.applicants} icon={Users} tone="violet" />
        </div>

        <div className="surface flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <h2 className="font-display text-base font-bold text-ink-900">Ready to score?</h2>
            <p className="mt-1 text-sm text-ink-500">
              Open the Screening Centre to review applicants, read criteria explanations and submit your assessments.
            </p>
          </div>
          <Link to="/screening" className="btn-primary shrink-0">
            Go to Screening Centre <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  const e = stats?.elections || {};
  const quickActions = [
    { to: '/elections/new', label: 'New election', icon: Plus, show: true, primary: true },
    { to: '/elections', label: 'Elections', icon: Building2, show: true },
    { to: '/voters', label: 'Voters', icon: Users, show: true },
    { to: '/screening', label: 'Screening', icon: ClipboardList, show: isOwner },
    { to: '/officers', label: 'Officers', icon: UserPlus, show: isOwner },
    { to: '/email-templates', label: 'Email templates', icon: Mail, show: isOwner },
  ].filter((a) => a.show);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-600">Election management</p>
          <h1 className="page-title mt-0.5">Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</h1>
          <p className="page-subtitle">Physics Department election operations overview.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {quickActions.map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className={`${action.primary ? 'btn-primary' : 'btn-secondary'} btn-sm`}
            >
              <action.icon className="h-3.5 w-3.5" /> {action.label}
            </Link>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-white/70" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-8">
          <StatCard label="Total elections" value={e.total ?? '--'} icon={Building2} tone="brand" />
          <StatCard label="Active elections" value={e.active ?? '--'} icon={ShieldAlert} tone="amber" />
          <StatCard label="Registered voters" value={stats?.voters?.registered ?? '--'} icon={Users} tone="blue" />
          <StatCard label="Accredited voters" value={stats?.voters?.accredited ?? '--'} icon={ClipboardList} tone="emerald" />
          <StatCard label="Voted" value={stats?.voters?.voted ?? '--'} icon={CheckCircle2} tone="violet" />
          <StatCard label="Yet to vote" value={stats?.voters?.yetToVote ?? '--'} icon={CalendarClock} tone="amber" />
          <StatCard label="Open complaints" value={stats?.complaints?.open ?? '--'} icon={MessageSquare} tone="amber" />
          <StatCard label="Open appeals" value={stats?.appeals?.open ?? '--'} icon={Gavel} tone="amber" />
        </div>
      )}

      {!loading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MiniStat label="Draft" value={e.draft ?? '--'} icon={FileText} />
          <MiniStat label="Upcoming" value={e.upcoming ?? '--'} icon={CalendarClock} />
          <MiniStat label="Completed" value={e.completed ?? '--'} icon={CheckCircle2} />
          <MiniStat label="Archived" value={e.archived ?? '--'} icon={Archive} />
        </div>
      )}

      {!loading && (stats?.live || []).filter((l: any) => l.status === 'voting').length > 0 && (
        <div className="surface animate-fade-up overflow-hidden">
          <div className="flex items-center gap-2 border-b border-ink-100 px-5 py-4 sm:px-6">
            <Vote className="h-4 w-4 text-brand-600" />
            <div>
              <h2 className="font-display text-base font-bold text-ink-900">Live voter turnout</h2>
              <p className="mt-0.5 text-xs text-ink-500">Ongoing elections — updates every 15 seconds.</p>
            </div>
          </div>
          <div className="divide-y divide-ink-100">
            {(stats?.live || [])
              .filter((l: any) => l.status === 'voting')
              .map((el: any) => {
                const pct = Math.min(100, Math.max(0, Number(el.turnoutPercent) || 0));
                return (
                  <div key={el.id} className="px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link to={`/elections/${el.id}`} className="text-sm font-semibold text-ink-900 hover:text-brand-600">
                        {el.name}
                      </Link>
                      <span className="font-display text-sm font-bold text-brand-700">{pct}% turnout</span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyan-400 transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
                      <span><strong className="text-ink-800">{el.voted}</strong> voted</span>
                      <span><strong className="text-ink-800">{el.yetToVote}</strong> accredited yet to vote</span>
                      <span><strong className="text-ink-800">{el.accredited}</strong> accredited</span>
                      <span><strong className="text-ink-800">{el.registered}</strong> registered</span>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="surface animate-fade-up overflow-hidden">
          <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-display text-base font-bold text-ink-900">Recent elections</h2>
              <p className="mt-0.5 text-xs text-ink-500">Jump back into setup, voting or certification.</p>
            </div>
            <Link to="/elections" className="btn-ghost btn-sm">View all <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          {elections.length ? (
            <div className="divide-y divide-ink-100">
              {elections.slice(0, 6).map((el: any) => (
                <div key={el.id} className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-ink-50/70 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink-900">{el.name}</p>
                    <p className="mt-0.5 text-xs text-ink-500">{el.session} • {el.type}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`${statusTone(el.status)} capitalize`}>{el.status}</span>
                    <Link to={`/elections/${el.id}`} className="btn-secondary btn-sm">Manage</Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center">
              <Building2 className="mx-auto h-8 w-8 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">No elections yet.</p>
              <Link to="/elections/new" className="btn-primary btn-sm mt-4">
                <Plus className="h-3.5 w-3.5" /> Create your first election
              </Link>
            </div>
          )}
        </div>

        <div className="surface animate-fade-up overflow-hidden">
          <div className="flex items-center gap-2 border-b border-ink-100 px-5 py-4 sm:px-6">
            <Activity className="h-4 w-4 text-brand-600" />
            <h2 className="font-display text-base font-bold text-ink-900">Recent activity</h2>
          </div>
          <div className="max-h-[360px] space-y-1 overflow-y-auto p-4 sm:p-5">
            {(stats?.recentActivity || []).length ? (
              (stats?.recentActivity || []).map((a: any) => (
                <div key={a.id} className="flex gap-3 rounded-xl px-2 py-2.5 transition hover:bg-ink-50/70">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-400" />
                  <div className="min-w-0">
                    <p className="text-sm text-ink-800">
                      <span className="font-semibold capitalize">{String(a.action || '').replace(/_/g, ' ')}</span>
                      {a.affected_record && <span className="text-ink-500"> on {String(a.affected_record).replace(/_/g, ' ')}</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400">{formatDateTime(a.timestamp)}</p>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-center">
                <Activity className="mx-auto h-7 w-7 text-ink-300" />
                <p className="mt-2 text-sm text-ink-500">No recent activity.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {isOwner && (
        <div className="surface flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink-900">Trustee &amp; certification controls</h2>
              <p className="mt-1 text-sm text-ink-500">
                Open an election to manage trustee key shares, then decrypt results, review analysis and generate
                reports on the election page once voting has ended.
              </p>
            </div>
          </div>
          <Link to="/elections" className="btn-secondary shrink-0">
            Open an election <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  );
}

const statTones: Record<string, string> = {
  brand: 'bg-brand-50 text-brand-600',
  amber: 'bg-amber-50 text-amber-600',
  blue: 'bg-sky-50 text-sky-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  violet: 'bg-violet-50 text-violet-600',
};

function StatCard({ label, value, icon: Icon, tone = 'brand' }: { label: string; value: any; icon: any; tone?: string }) {
  return (
    <div className="surface animate-fade-up flex items-center gap-4 p-5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${statTones[tone] || statTones.brand}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-ink-500">{label}</p>
        <p className="mt-0.5 font-display text-2xl font-bold text-ink-900">{value ?? '--'}</p>
      </div>
    </div>
  );
}

function MiniStat({ label, value, icon: Icon }: { label: string; value: any; icon: any }) {
  return (
    <div className="surface flex items-center gap-3 p-3.5 sm:p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-500">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-ink-500">{label}</p>
        <p className="font-display text-lg font-bold leading-tight text-ink-900">{value ?? '--'}</p>
      </div>
    </div>
  );
}
