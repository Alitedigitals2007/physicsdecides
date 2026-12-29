import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDateRange } from '../lib/schedule';
import { Globe, ArrowRight, CalendarDays, ShieldCheck, Building2, AlertCircle } from 'lucide-react';

function statusTone(status?: string) {
  switch (String(status || '').toLowerCase()) {
    case 'active':
    case 'open':
    case 'voting':
      return 'badge-success';
    case 'upcoming':
      return 'badge-info';
    case 'completed':
    case 'published':
      return 'badge-neutral';
    case 'closed':
      return 'badge-warning';
    default:
      return 'badge-neutral';
  }
}

export default function PublicElections() {
  const [elections, setElections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/public')
      .then((d: any) => setElections(d.elections || []))
      .catch((err: any) => setError(err.data?.error || 'Could not load public elections'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="relative isolate overflow-hidden rounded-3xl border border-ink-200/70 bg-gradient-to-br from-brand-700 via-brand-600 to-brand-900 px-5 py-8 text-white sm:px-8 sm:py-10">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-accent-400/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide backdrop-blur">
            <Globe className="h-3.5 w-3.5" /> Public portal
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight sm:text-3xl">Public Elections</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/80 sm:text-base">
            View published elections, approved candidates and certified results. Voters should use the personal accreditation link sent by the election team.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/verify" className="btn bg-white px-4 py-2 text-brand-800 hover:bg-brand-50">
              <ShieldCheck className="h-4 w-4" /> Verify a ballot receipt
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl bg-white/70" />
          ))}
        </div>
      ) : elections.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {elections.map((e, index) => (
            <Link
              key={e.id}
              to={`/public/${e.id}`}
              className="surface surface-hover animate-fade-up group flex flex-col p-5 sm:p-6"
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold leading-snug text-ink-900 group-hover:text-brand-700">
                      {e.name}
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-ink-500">
                      {[e.type, e.session].filter(Boolean).join(' • ')}
                    </p>
                  </div>
                </div>
                <span className={`${statusTone(e.status)} shrink-0 capitalize`}>{e.status}</span>
              </div>
              {e.description && (
                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-500">{e.description}</p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                {(e.starts_at || e.ends_at) && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">
                    <CalendarDays className="h-3.5 w-3.5" /> {formatDateRange(e.starts_at, e.ends_at)}
                  </span>
                )}
              </div>
              <div className="mt-auto flex items-center justify-between border-t border-ink-100 pt-4">
                <span className="text-xs font-medium text-ink-400">View candidates &amp; details</span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 transition group-hover:gap-2">
                  Open <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-white/60 p-12 text-center">
          <Globe className="mx-auto h-9 w-9 text-ink-300" />
          <h2 className="mt-3 font-display text-base font-bold text-ink-800">No public elections yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">
            Public elections and results will appear here once they are published by the election team.
          </p>
        </div>
      )}
    </div>
  );
}
