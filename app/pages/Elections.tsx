import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Plus, Search, CalendarClock, ArrowUpRight, Building2, Clock3, CircleDot } from 'lucide-react';
import { describeElectionTimer } from '../lib/schedule';
import { useNow } from '../lib/useNow';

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

export default function Elections() {
  const [elections, setElections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const now = useNow(1000);

  useEffect(() => {
    api
      .get('/elections')
      .then((d: any) => {
        setElections(d.elections || []);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load elections');
        setLoading(false);
      });
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return elections.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (!q) return true;
      return `${e.name} ${e.type} ${e.session}`.toLowerCase().includes(q);
    });
  }, [elections, query, statusFilter]);

  const statuses = useMemo(() => ['all', ...Array.from(new Set(elections.map((e) => e.status)))], [elections]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Manage</p>
          <h1 className="page-title mt-1">Elections</h1>
          <p className="page-subtitle">Set positions, candidates, voters, accreditation and voting windows.</p>
        </div>
        <Link to="/elections/new" className="btn-primary self-start sm:self-auto">
          <Plus className="h-4 w-4" /> Create Election
        </Link>
      </div>

      <div className="surface p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search elections..."
              className="input pl-10"
            />
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  statusFilter === status
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-ink-100 text-ink-600 hover:bg-ink-200'
                }`}
              >
                {status === 'all' ? 'All' : status.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface h-48 animate-pulse bg-ink-100/60" />
          ))}
        </div>
      ) : filtered.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((e, index) => {
            const timer = describeElectionTimer(e, now);
            return (
              <Link
                key={e.id}
                to={`/elections/${e.id}`}
                className="surface surface-hover group animate-fade-up flex flex-col p-5"
                style={{ animationDelay: `${Math.min(index, 6) * 55}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <span className={`${STATUS_STYLES[e.status] || 'badge-neutral'} capitalize`}>
                    <CircleDot className="h-3 w-3" /> {e.status}
                  </span>
                </div>
                <h2 className="mt-4 font-display text-lg font-bold leading-snug text-ink-900">{e.name}</h2>
                <p className="mt-1 text-sm text-ink-500">
                  {e.type} <span className="text-ink-300">•</span> {e.session}
                </p>

                <div className="mt-4 rounded-xl border border-ink-100 bg-ink-50/70 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-ink-500">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {timer.detail}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    {timer.countdown ? (
                      <>
                        <span className="text-xs font-semibold text-ink-600">{timer.label}</span>
                        <span className={`font-mono text-sm font-bold ${timer.state === 'upcoming' ? 'text-brand-600' : timer.state === 'open' ? 'text-emerald-600' : 'text-ink-500'}`}>
                          {timer.countdown}
                        </span>
                      </>
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs font-medium text-ink-500">
                        <Clock3 className="h-3.5 w-3.5" /> {timer.label}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between text-sm">
                  <span className="font-semibold text-brand-600">Open setup hub</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-brand-600 transition group-hover:translate-x-0.5 group-hover:bg-brand-600 group-hover:text-white">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="surface flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Building2 className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold">No elections found</h2>
          <p className="mt-1 max-w-sm text-sm text-ink-500">
            {elections.length ? 'Try a different search or filter.' : 'Create your first election to get started.'}
          </p>
          {!elections.length && (
            <Link to="/elections/new" className="btn-primary mt-5">
              <Plus className="h-4 w-4" /> Create Election
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
