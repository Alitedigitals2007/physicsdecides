import type { Req, Res } from './lib/response';
import { json } from './lib/response';
import accreditation from './handlers/accreditation';
import appeals from './handlers/appeals';
import archives from './handlers/archives';
import audit from './handlers/audit';
import auth from './handlers/auth';
import ballot from './handlers/ballot';
import candidates from './handlers/candidates';
import complaints from './handlers/complaints';
import dashboard from './handlers/dashboard';
import elections from './handlers/elections';
import emailTemplates from './handlers/email-templates';
import importHandler from './handlers/import';
import lifecycle from './handlers/lifecycle';
import notifications from './handlers/notifications';
import officers from './handlers/officers';
import positions from './handlers/positions';
import publicHandler from './handlers/public';
import publicComplaints from './handlers/public-complaints';
import publicAppeals from './handlers/public-appeals';
import complaintManagers from './handlers/complaint-managers';
import voterComplaints from './handlers/voter-complaints';
import reports from './handlers/reports';
import results from './handlers/results';
import screening from './handlers/screening';
import screeningApplicants from './handlers/screening-applicants';
import screeningAssessments from './handlers/screening-assessments';
import screeningAssignments from './handlers/screening-assignments';
import screeningFields from './handlers/screening-fields';
import screeningResults from './handlers/screening-results';
import screeningScores from './handlers/screening-scores';
import screeningSections from './handlers/screening-sections';
import screeningSubmissions from './handlers/screening-submissions';
import tally from './handlers/tally';
import verifyBallot from './handlers/verify-ballot';
import voters from './handlers/voters';

const handlers: Record<string, (req: Req, res: Res) => Promise<void> | void> = {
  'accreditation': accreditation,
  'appeals': appeals,
  'archives': archives,
  'audit': audit,
  'auth': auth,
  'ballot': ballot,
  'candidates': candidates,
  'complaints': complaints,
  'dashboard': dashboard,
  'elections': elections,
  'email-templates': emailTemplates,
  'import': importHandler,
  'lifecycle': lifecycle,
  'notifications': notifications,
  'officers': officers,
  'positions': positions,
  'public': publicHandler,
  'public-complaints': publicComplaints,
  'public-appeals': publicAppeals,
  'complaint-managers': complaintManagers,
  'voter-complaints': voterComplaints,
  'reports': reports,
  'results': results,
  'screening': screening,
  'screening-applicants': screeningApplicants,
  'screening-assessments': screeningAssessments,
  'screening-assignments': screeningAssignments,
  'screening-fields': screeningFields,
  'screening-results': screeningResults,
  'screening-scores': screeningScores,
  'screening-sections': screeningSections,
  'screening-submissions': screeningSubmissions,
  'tally': tally,
  'verify-ballot': verifyBallot,
  'voters': voters,
};

function parseUrl(raw: string | undefined) {
  return new URL(raw || '/', 'http://localhost');
}

export async function dispatch(req: Req, res: Res) {
  const url = parseUrl(req.url);
  if (url.pathname === '/api' || url.pathname === '/api/index') {
    const rawRoute = url.searchParams.get('route') ?? (req as any).query?.route;
    if (rawRoute !== undefined && rawRoute !== null) {
      const route = Array.isArray(rawRoute) ? rawRoute.join('/') : String(rawRoute);
      url.searchParams.delete('route');
      const qs = url.searchParams.toString();
      req.url = `/api/${route.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
    }
  }
  const segments = parseUrl(req.url).pathname.split('/').filter(Boolean);
  const endpoint = segments[0] === 'api' ? segments[1] : undefined;
  const handler = endpoint ? handlers[endpoint] : undefined;
  if (!handler) {
    json(res, 404, { error: 'Not found' });
    return;
  }
  await handler(req, res);
}
