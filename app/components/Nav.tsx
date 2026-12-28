import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { UserCircle, Users, Building, ClipboardList, FileText, LogOut, LayoutDashboard, CheckCircle2, UserPlus, Upload, Globe, MessageSquare, Scale, BarChart3, History, ShieldCheck, Bell, Mail, Archive } from 'lucide-react';

const allNavItems = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['platform_owner', 'election_officer', 'screening_officer'] },
  { path: '/elections', label: 'Elections', icon: Building, roles: ['platform_owner', 'election_officer'] },
  { path: '/positions', label: 'Positions', icon: ClipboardList, roles: ['platform_owner', 'election_officer'] },
  { path: '/candidates', label: 'Candidates', icon: Users, roles: ['platform_owner', 'election_officer'] },
  { path: '/voters', label: 'Voters', icon: UserCircle, roles: ['platform_owner', 'election_officer'] },
  { path: '/screening', label: 'Screening Centre', icon: FileText, roles: ['platform_owner', 'screening_officer'] },
  { path: '/results', label: 'Results', icon: CheckCircle2, roles: ['platform_owner', 'election_officer'] },
  { path: '/complaints', label: 'Complaints', icon: MessageSquare, roles: ['platform_owner', 'election_officer', 'screening_officer'] },
  { path: '/appeals', label: 'Appeals', icon: Scale, roles: ['platform_owner', 'election_officer', 'screening_officer'] },
  { path: '/reports', label: 'Reports', icon: BarChart3, roles: ['platform_owner', 'election_officer', 'screening_officer'] },
  { path: '/audit', label: 'Audit Logs', icon: History, roles: ['platform_owner'] },
  { path: '/archives', label: 'Archives', icon: Archive, roles: ['platform_owner', 'election_officer', 'screening_officer'] },
  { path: '/email-templates', label: 'Email Templates', icon: Mail, roles: ['platform_owner'] },
  { path: '/officers', label: 'Officers', icon: UserPlus, roles: ['platform_owner'] },
  { path: '/import', label: 'Bulk Import', icon: Upload, roles: ['platform_owner', 'election_officer', 'screening_officer'] },
  { path: '/public', label: 'Public Site', icon: Globe, roles: ['platform_owner', 'election_officer', 'screening_officer', ''] },
];

export function Nav() {
  const { user, logout } = useAuth();
  const role = user?.role ?? '';
  const navItems = allNavItems.filter((item) => item.roles.includes(role));
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    let mounted = true;
    const loadUnread = () => {
      Promise.resolve(api.get('/notifications?limit=1'))
        .then((d: any) => {
          if (mounted) setUnread(d?.unread || 0);
        })
        .catch(() => {});
    };
    loadUnread();
    const timer = setInterval(loadUnread, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [user]);

  return (
    <nav className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 bg-brand-600 rounded flex items-center justify-center text-white font-bold text-sm">E</div>
            <span className="font-bold text-brand-900 text-lg">Electionary</span>
          </div>
          <div className="hidden md:flex flex-1 items-center justify-center gap-0.5 overflow-x-auto mx-2">
            {navItems.map((item) => (
              <Link key={item.path} to={item.path} className="px-2.5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-brand-600 rounded transition whitespace-nowrap">
                {item.label}
              </Link>
            ))}
          </div>
          <div className="flex items-center gap-4 shrink-0">
            {user ? (
              <>
                <Link to="/notifications" className="relative text-gray-600 hover:text-brand-600 p-1" title="Notifications">
                  <Bell className="w-5 h-5" />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </Link>
                <Link to="/security" className="text-sm text-gray-600 hover:text-brand-600 flex items-center gap-1" title="Account security">
                  <ShieldCheck className="w-4 h-4" /> <span className="hidden sm:inline">Security</span>
                </Link>
                <span className="text-sm text-gray-600">{user.name}</span>
                <button onClick={logout} className="text-sm text-red-600 hover:text-red-800 font-medium">
                  <LogOut className="w-4 h-4 mr-1 inline" /> Sign out
                </button>
              </>
            ) : (
              <Link to="/login" className="text-sm text-brand-600 hover:underline font-medium">Sign in</Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
