import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Nav } from './components/Nav';
import Login from './pages/Login';
import AuthVerify from './pages/AuthVerify';
import InviteAccept from './pages/InviteAccept';
import Dashboard from './pages/Dashboard';
import Elections from './pages/Elections';
import ElectionNew from './pages/ElectionNew';
import ElectionDetail from './pages/ElectionDetail';
import Home from './pages/Home';
import Positions from './pages/Positions';
import Candidates from './pages/Candidates';
import Voters from './pages/Voters';
import Accreditation from './pages/Accreditation';
import Vote from './pages/Vote';
import VerifyBallot from './pages/VerifyBallot';
import Screening from './pages/Screening';
import ScreeningDetail from './pages/ScreeningDetail';
import Officers from './pages/Officers';
import BulkImport from './pages/BulkImport';
import PublicElections from './pages/PublicElections';
import PublicElection from './pages/PublicElection';
import PublicComplaints from './pages/PublicComplaints';
import PublicAppeals from './pages/PublicAppeals';
import ScreeningPublic from './pages/ScreeningPublic';
import Complaints from './pages/Complaints';
import Appeals from './pages/Appeals';
import Reports from './pages/Reports';
import AuditLogs from './pages/AuditLogs';
import Security from './pages/Security';
import EmailTemplates from './pages/EmailTemplates';
import Notifications from './pages/Notifications';
import Archives from './pages/Archives';

function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function Shell() {
  const location = useLocation();
  const fullBleed = location.pathname === '/';
  return (
    <div className="min-h-screen">
      <Nav />
      <main className={fullBleed ? '' : 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8'}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/auth/verify" element={<AuthVerify />} />
          <Route path="/auth/accept-invite" element={<InviteAccept />} />
          <Route path="/accreditation" element={<Accreditation />} />
          <Route path="/vote" element={<Vote />} />
          <Route path="/verify" element={<VerifyBallot />} />
          <Route path="/public" element={<PublicElections />} />
          <Route path="/public/:id" element={<PublicElection />} />
          <Route path="/public/complaints" element={<PublicComplaints />} />
          <Route path="/public/complaints/:id" element={<PublicComplaints />} />
          <Route path="/public/appeals" element={<PublicAppeals />} />
          <Route path="/public/appeals/:id" element={<PublicAppeals />} />
          <Route path="/public/screening/:id" element={<ScreeningPublic />} />
          <Route path="/" element={<Home />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/elections" element={<Elections />} />
            <Route path="/elections/new" element={<ElectionNew />} />
            <Route path="/elections/:id" element={<ElectionDetail />} />
            <Route path="/elections/:id/positions" element={<Positions />} />
            <Route path="/elections/:id/candidates" element={<Candidates />} />
            <Route path="/elections/:id/voters" element={<Voters />} />
            <Route path="/positions" element={<Positions />} />
            <Route path="/positions/:id" element={<Positions />} />
            <Route path="/candidates" element={<Candidates />} />
            <Route path="/candidates/:id" element={<Candidates />} />
            <Route path="/voters" element={<Voters />} />
            <Route path="/voters/:id" element={<Voters />} />
            <Route path="/screening" element={<Screening />} />
            <Route path="/screening/:id" element={<ScreeningDetail />} />
            <Route path="/results" element={<Navigate to="/elections" replace />} />
            <Route path="/complaints" element={<Complaints />} />
            <Route path="/appeals" element={<Appeals />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/audit" element={<AuditLogs />} />
            <Route path="/security" element={<Security />} />
            <Route path="/email-templates" element={<EmailTemplates />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/archives" element={<Archives />} />
            <Route path="/officers" element={<Officers />} />
            <Route path="/import" element={<BulkImport />} />
          </Route>
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
