import { Req, Res } from './response';
import { getSessionFromReq, requireRole } from '../../lib/auth';

export async function withAuth(
  req: Req,
  res: Res,
  allowed: string[] = ['platform_owner', 'election_officer', 'screening_officer'],
  handler: (user: any) => Promise<void>
) {
  try {
    const user = await requireRole(req, allowed);
    await handler(user);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthenticated';
    const status = message === 'Unauthenticated' ? 401 : 403;
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: message }));
  }
}
