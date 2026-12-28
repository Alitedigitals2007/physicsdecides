import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Building, Users, ClipboardList, ShieldAlert, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<any>(null);
  const [elections, setElections] = useState<any[]>([]);

  useEffect(() => {
    api.get('/dashboard').then((d: any) => setStats(d)).catch(() => setStats(null));
    if (user && user.role !== 'screening_officer') {
      api.get('/elections').then((d: any) => setElections(d.elections || [])).catch(() => {});
    }
  }, [user]);

  if (user?.role === 'screening_officer') {
    const s = stats?.screening;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Screening Officer Dashboard</h1>
          <p className="text-gray-600 mt-1">Your assigned screening exercises</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard label="Assigned exercises" value={s?.exercises} icon={FileText} color="bg-purple-500" />
          <StatCard label="In progress" value={s?.inProgress} icon={ClipboardList} color="bg-amber-500" />
          <StatCard label="Applicants" value={s?.applicants} icon={Users} color="bg-blue-500" />
        </div>
        <Link to="/screening" className="inline-block px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium">Go to Screening Centre</Link>
      </div>
    );
  }

  const e = stats?.elections || {};
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600 mt-1">Physics Department Election Management</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Elections" value={e.total ?? '--'} icon={Building} color="bg-brand-500" />
        <StatCard label="Active Elections" value={e.active ?? '--'} icon={ShieldAlert} color="bg-amber-500" />
        <StatCard label="Registered Voters" value={stats?.voters?.registered ?? '--'} icon={Users} color="bg-blue-500" />
        <StatCard label="Accredited Voters" value={stats?.voters?.accredited ?? '--'} icon={ClipboardList} color="bg-green-500" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Draft" value={e.draft ?? '--'} icon={Building} color="bg-gray-400" />
        <StatCard label="Upcoming" value={e.upcoming ?? '--'} icon={Building} color="bg-blue-400" />
        <StatCard label="Completed" value={e.completed ?? '--'} icon={Building} color="bg-green-600" />
        <StatCard label="Archived" value={e.archived ?? '--'} icon={Building} color="bg-gray-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
            <h2 className="font-semibold text-gray-900">Recent Elections</h2>
            <Link to="/elections" className="text-sm text-brand-600 hover:underline font-medium">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {elections.slice(0, 6).map((el: any) => (
                  <tr key={el.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-gray-900 font-medium">{el.name}</td>
                    <td className="px-4 py-3 text-gray-600">{el.session}</td>
                    <td className="px-4 py-3"><span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-600">{el.status}</span></td>
                    <td className="px-4 py-3 text-right"><Link to={`/elections/${el.id}`} className="text-brand-600 hover:underline font-medium">Manage</Link></td>
                  </tr>
                ))}
                {!elections.length && (
                  <tr><td className="px-4 py-8 text-center text-gray-500">No elections yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="font-semibold text-gray-900">Recent Activity</h2>
          </div>
          <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
            {(stats?.recentActivity || []).map((a: any) => (
              <div key={a.id} className="text-sm border-b border-gray-100 pb-2">
                <span className="font-medium text-gray-800">{a.action.replace(/_/g, ' ')}</span>
                <span className="text-gray-500"> on {a.affected_record}</span>
                <div className="text-xs text-gray-400">{new Date(a.timestamp).toLocaleString()}</div>
              </div>
            ))}
            {!stats?.recentActivity?.length && <p className="text-sm text-gray-500">No recent activity.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color }: { label: string; value: any; icon: any; color: string }) {
  return (
    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
      <div className={`w-10 h-10 rounded-lg ${color} flex items-center justify-center text-white mb-4`}>
        <Icon size={20} />
      </div>
      <p className="text-sm text-gray-500">{label}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1">{value ?? '--'}</p>
    </div>
  );
}
