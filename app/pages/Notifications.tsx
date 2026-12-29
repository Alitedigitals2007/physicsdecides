import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/schedule';
import { Bell, BellOff, Check, CheckCheck, Loader2, Trash2 } from 'lucide-react';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

const TYPE_COLORS: Record<string, string> = {
  complaint: 'bg-amber-50 text-amber-700 ring-amber-600/15',
  appeal: 'bg-orange-50 text-orange-700 ring-orange-600/15',
  election: 'bg-brand-50 text-brand-700 ring-brand-600/15',
  tally: 'bg-violet-50 text-violet-700 ring-violet-600/15',
  screening: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  officer: 'bg-sky-50 text-sky-700 ring-sky-600/15',
};

export default function Notifications() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = () => {
    api
      .get('/notifications?limit=100')
      .then((d: any) => {
        setItems(d.notifications || []);
        setUnread(d.unread || 0);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load notifications');
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (n: Notification) => {
    setBusyId(n.id);
    try {
      const d: any = await api.patch('/notifications', { id: n.id, is_read: !n.is_read });
      setUnread(d.unread ?? unread);
      setItems((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, is_read: !n.is_read } : item))
      );
    } catch (err: any) {
      setError(err.data?.error || 'Could not update notification');
    } finally {
      setBusyId('');
    }
  };

  const markAll = async () => {
    try {
      await api.patch('/notifications', { action: 'mark_all_read' });
      setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
      setUnread(0);
    } catch (err: any) {
      setError(err.data?.error || 'Could not mark all as read');
    }
  };

  const remove = async (n: Notification) => {
    setBusyId(n.id);
    try {
      const d: any = await api.del(`/notifications?id=${n.id}`);
      setItems((prev) => prev.filter((item) => item.id !== n.id));
      setUnread(d.unread ?? unread);
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete notification');
    } finally {
      setBusyId('');
    }
  };

  const visible = filter === 'unread' ? items.filter((n) => !n.is_read) : items;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Updates</p>
            <h1 className="page-title">Notifications</h1>
            <p className="page-subtitle">Stay on top of elections, complaints, appeals and screening activity.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-ink-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setFilter('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === 'all' ? 'bg-ink-900 text-white shadow-sm' : 'text-ink-500 hover:bg-ink-50 hover:text-ink-800'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === 'unread' ? 'bg-ink-900 text-white shadow-sm' : 'text-ink-500 hover:bg-ink-50 hover:text-ink-800'
              }`}
            >
              Unread {unread > 0 && <span className="ml-0.5 opacity-80">({unread})</span>}
            </button>
          </div>
          <button
            onClick={markAll}
            disabled={unread === 0}
            className="btn-secondary btn-sm"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </button>
        </div>
      </div>

      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="surface animate-fade-up overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-sm text-ink-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
            Loading notifications...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
              <BellOff className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-medium text-ink-700">
              {filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}
            </p>
            <p className="mt-1 text-xs text-ink-400">
              {filter === 'unread'
                ? 'New updates will appear here when there is activity to review.'
                : 'Activity from your elections and screening exercises will show up here.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-ink-100">
            {visible.map((n) => (
              <div
                key={n.id}
                className={`flex items-start gap-3 p-4 transition sm:p-5 ${
                  n.is_read ? 'bg-white hover:bg-ink-50/60' : 'bg-brand-50/40 hover:bg-brand-50/70'
                }`}
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-ink-200' : 'bg-brand-600'}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={`text-sm ${n.is_read ? 'font-medium text-ink-700' : 'font-semibold text-ink-900'}`}>
                      {n.title}
                    </p>
                    <span
                      className={`badge ring-1 ring-inset ${TYPE_COLORS[n.type] || 'bg-ink-100 text-ink-600 ring-ink-200'}`}
                    >
                      {n.type}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-sm leading-relaxed text-ink-600">{n.message}</p>
                  <p className="mt-1.5 text-xs text-ink-400">{formatDateTime(n.created_at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => markRead(n)}
                    disabled={busyId === n.id}
                    className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 disabled:opacity-50"
                    title={n.is_read ? 'Mark unread' : 'Mark read'}
                  >
                    {busyId === n.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  </button>
                  <button
                    onClick={() => remove(n)}
                    disabled={busyId === n.id}
                    className="rounded-lg p-2 text-ink-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
