import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

const TYPE_COLORS: Record<string, string> = {
  complaint: 'bg-amber-100 text-amber-700',
  appeal: 'bg-orange-100 text-orange-700',
  election: 'bg-brand-100 text-brand-700',
  tally: 'bg-purple-100 text-purple-700',
  screening: 'bg-green-100 text-green-700',
  officer: 'bg-blue-100 text-blue-700',
};

export default function Notifications() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
    try {
      const d: any = await api.patch('/notifications', { id: n.id, is_read: !n.is_read });
      setUnread(d.unread ?? unread);
      setItems((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, is_read: !n.is_read } : item))
      );
    } catch (err: any) {
      setError(err.data?.error || 'Could not update notification');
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
    try {
      const d: any = await api.del(`/notifications?id=${n.id}`);
      setItems((prev) => prev.filter((item) => item.id !== n.id));
      setUnread(d.unread ?? unread);
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete notification');
    }
  };

  const visible = filter === 'unread' ? items.filter((n) => !n.is_read) : items;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Bell size={22} className="text-brand-600" /> Notifications
          {unread > 0 && (
            <span className="text-xs bg-red-500 text-white rounded-full px-2 py-0.5">{unread}</span>
          )}
        </h1>
        <div className="flex items-center gap-2">
          <div className="flex border border-gray-200 rounded-lg overflow-hidden text-sm">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 ${filter === 'all' ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 ${filter === 'unread' ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              Unread
            </button>
          </div>
          <button
            onClick={markAll}
            disabled={unread === 0}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 flex items-center gap-1"
          >
            <CheckCheck size={15} /> Mark all read
          </button>
        </div>
      </div>

      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
        {loading ? (
          <p className="p-6 text-sm text-gray-500 text-center">Loading...</p>
        ) : visible.length === 0 ? (
          <p className="p-6 text-sm text-gray-500 text-center">
            {filter === 'unread' ? 'No unread notifications.' : 'No notifications yet.'}
          </p>
        ) : (
          visible.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start gap-3 ${n.is_read ? '' : 'bg-brand-50/40'}`}
            >
              <span className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${n.is_read ? 'bg-transparent' : 'bg-brand-600'}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={`text-sm ${n.is_read ? 'text-gray-700' : 'text-gray-900 font-semibold'}`}>
                    {n.title}
                  </p>
                  <span className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded font-medium ${TYPE_COLORS[n.type] || 'bg-gray-100 text-gray-600'}`}>
                    {n.type}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-0.5 break-words">{n.message}</p>
                <p className="text-xs text-gray-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => markRead(n)}
                  className="p-1.5 text-gray-500 hover:text-brand-600 hover:bg-gray-100 rounded"
                  title={n.is_read ? 'Mark unread' : 'Mark read'}
                >
                  <Check size={15} />
                </button>
                <button
                  onClick={() => remove(n)}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-gray-100 rounded"
                  title="Delete"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
