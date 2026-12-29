import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { elections } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { notifyRoles } from '../../lib/notifications';
import { validateElectionSchedule } from '../../lib/election-window';
import { eq, desc } from 'drizzle-orm';
import { syncElectionLifecycle } from '../../lib/lifecycle';

function cleanElectionPayload(body: Record<string, any>, existing?: { starts_at?: Date | null; ends_at?: Date | null }) {
  const { reason: _reason, starts_at, ends_at, ...rest } = body;
  const payload: Record<string, any> = { ...rest };
  if ('starts_at' in body || 'ends_at' in body) {
    const schedule = validateElectionSchedule(
      'starts_at' in body ? starts_at : existing?.starts_at,
      'ends_at' in body ? ends_at : existing?.ends_at
    );
    if ('starts_at' in body) payload.starts_at = schedule.starts_at;
    if ('ends_at' in body) payload.ends_at = schedule.ends_at;
  }
  return payload;
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async (user) => {
      await syncElectionLifecycle();
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [election] = await db.select().from(elections).where(eq(elections.id, id));
          if (!election) return json(res, 404, { error: 'Election not found' });
          return json(res, 200, { election });
        }
        const list = await db.select().from(elections).orderBy(desc(elections.created_at));
        return json(res, 200, { elections: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        const payload = cleanElectionPayload(body);
        const [election] = await db.insert(elections).values({
          ...payload,
          created_by: user.id,
        } as any).returning();
        await auditLog({ actorId: user.id, action: 'election_created', affectedRecord: 'elections', affectedRecordId: election.id, metadata: { name: election.name, type: election.type } });
        return json(res, 201, { election });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const [before] = await db.select().from(elections).where(eq(elections.id, id));
        if (!before) return json(res, 404, { error: 'Election not found' });
        const payload = cleanElectionPayload(body, before);
        const [election] = await db.update(elections).set({ ...payload, updated_at: new Date() }).where(eq(elections.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'election_updated', affectedRecord: 'elections', affectedRecordId: id, reason: body.reason, metadata: { fields: Object.keys(body).filter((k) => k !== 'reason') } });
        if (election && before && before.status !== election.status) {
          await notifyRoles(
            ['election_officer'],
            {
              title: 'Election status updated',
              message: `${election.name} is now ${election.status}.`,
              type: 'election',
            },
            { excludeUserId: user.id }
          );
        }
        return json(res, 200, { election });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(elections).where(eq(elections.id, id));
        await auditLog({ actorId: user.id, action: 'election_deleted', affectedRecord: 'elections', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
