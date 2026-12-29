import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  UserCircle, Users, Building, ClipboardList, FileText, LogOut, LayoutDashboard,
  CheckCircle2, UserPlus, Upload, Globe, MessageSquare, Scale, BarChart3, History,
  ShieldCheck, Bell, Mail, Archive, Menu, X, ChevronDown, Vote, Home as HomeIcon,
} from 'lucide-react';

const allNavItems = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['platform_owner', 'election_officer', 'screening_officer'], primary: true },
  { path: '/elections', label: 'Elections', icon: Building, roles: ['platform_owner', 'election_officer'], primary: true },
  { path: '/positions', label: 'Positions', icon: ClipboardList, roles: ['platform_owner', 'election_officer'] },
  { path: '/candidates', label: 'Candidates', icon: Users, roles: ['platform_owner', 'election_officer'] },
  { path: '/voters', label: 'Voters', icon: UserCircle, roles: ['platform_owner', 'election_officer'] },
  { path: '/screening', label: 'Screening Centre', icon: FileText, roles: ['platform_owner', 'screening_officer'], primary: true },
  { path: '/results', label: 'Results', icon: CheckCircle2, roles: ['platform_owner', 'election_officer'], primary: true },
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

const publicLinks = [
  { path: '/', label: 'Home' },
  { path: '/public', label: 'Public elections' },
  { path: '/verify', label: 'Verify ballot' },
];

export function Nav() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const role = user?.role ?? '';
  const navItems = allNavItems.filter((item) => item.roles.includes(role));
  const primaryItems = navItems.filter((item) => item.primary);
  const secondaryItems = navItems.filter((item) => !item.primary);
  const [unread, setUnread] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setMoreOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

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

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-brand-50 text-brand-700'
        : 'text-ink-600 hover:bg-ink-100/70 hover:text-ink-900'
    }`;

  return (
    <nav className="nav-blur sticky top-0 z-40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3">
          <Link to={user ? '/dashboard' : '/'} className="group flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-sm font-bold text-white shadow-glow transition group-hover:scale-105">
              E
            </div>
            <div className="leading-tight">
              <span className="block font-display text-[17px] font-bold tracking-tight text-ink-900">Electionary</span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-500 sm:block">Physics Dept</span>
            </div>
          </Link>

          {user ? (
            <div className="hidden flex-1 items-center justify-center gap-1 lg:flex">
              {primaryItems.map((item) => (
                <NavLink key={item.path} to={item.path} className={linkClass}>
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              ))}
              {secondaryItems.length > 0 && (
                <div className="relative" ref={moreRef}>
                  <button
                    type="button"
                    onClick={() => setMoreOpen((v) => !v)}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      moreOpen ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100/70 hover:text-ink-900'
                    }`}
                    aria-expanded={moreOpen}
                  >
                    More <ChevronDown className={`h-4 w-4 transition ${moreOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {moreOpen && (
                    <div className="absolute right-0 mt-2 w-64 origin-top-right animate-fade-up rounded-2xl border border-ink-200 bg-white p-2 shadow-lift">
                      {secondaryItems.map((item) => (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                              isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900'
                            }`
                          }
                        >
                          <item.icon className="h-4 w-4" />
                          {item.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="hidden flex-1 items-center justify-center gap-1 md:flex">
              {publicLinks.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-2 text-sm font-medium transition ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100/70 hover:text-ink-900'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2">
            {user ? (
              <>
                <Link
                  to="/notifications"
                  className="relative rounded-xl p-2 text-ink-600 transition hover:bg-ink-100 hover:text-brand-600"
                  title="Notifications"
                  aria-label="Notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </Link>
                <Link
                  to="/security"
                  className="hidden items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm text-ink-600 transition hover:bg-ink-100 hover:text-brand-600 sm:flex"
                  title="Account security"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span className="hidden xl:inline">Security</span>
                </Link>
                <div className="hidden items-center gap-2 rounded-xl border border-ink-200/70 bg-white/60 px-2 py-1.5 md:flex">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-100 text-xs font-bold text-brand-700">
                    {user.name?.slice(0, 1).toUpperCase() || 'U'}
                  </span>
                  <div className="leading-tight">
                    <p className="max-w-[120px] truncate text-xs font-semibold text-ink-800">{user.name}</p>
                    <p className="text-[10px] capitalize text-ink-400">{user.role.replace('_', ' ')}</p>
                  </div>
                </div>
                <button
                  onClick={logout}
                  className="hidden items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 hover:text-red-700 sm:flex"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden lg:inline">Sign out</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="rounded-xl p-2 text-ink-700 transition hover:bg-ink-100 lg:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-primary btn-sm sm:px-4 sm:py-2 sm:text-sm">
                  Sign in
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="rounded-xl p-2 text-ink-700 transition hover:bg-ink-100 md:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 animate-fade-in bg-ink-950/40 backdrop-blur-sm"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="safe-bottom absolute right-0 top-0 flex h-full w-[86%] max-w-sm animate-slide-in-right flex-col overflow-y-auto bg-white shadow-lift">
            <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-sm font-bold text-white">E</div>
                <div>
                  <p className="font-display text-base font-bold text-ink-900">Electionary</p>
                  {user && <p className="text-xs text-ink-400">{user.name}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl p-2 text-ink-500 hover:bg-ink-100"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-1 px-3 py-4">
              {user
                ? navItems.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${
                          isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-700 hover:bg-ink-50'
                        }`
                      }
                    >
                      <item.icon className="h-[18px] w-[18px]" />
                      {item.label}
                    </NavLink>
                  ))
                : publicLinks.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end={item.path === '/'}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${
                          isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-700 hover:bg-ink-50'
                        }`
                      }
                    >
                      {item.path === '/' ? <HomeIcon className="h-[18px] w-[18px]" /> : item.path === '/verify' ? <Vote className="h-[18px] w-[18px]" /> : <Globe className="h-[18px] w-[18px]" />}
                      {item.label}
                    </NavLink>
                  ))}
            </div>

            {user && (
              <div className="space-y-2 border-t border-ink-100 p-4">
                <div className="flex items-center gap-3 rounded-xl bg-ink-50 px-3 py-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-sm font-bold text-brand-700">
                    {user.name?.slice(0, 1).toUpperCase() || 'U'}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink-900">{user.name}</p>
                    <p className="text-xs capitalize text-ink-500">{user.role.replace('_', ' ')}</p>
                  </div>
                </div>
                <Link
                  to="/security"
                  className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-600 hover:bg-ink-50"
                >
                  <ShieldCheck className="h-4 w-4" /> Account security
                </Link>
                <button
                  onClick={logout}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </nav>
  );
}
