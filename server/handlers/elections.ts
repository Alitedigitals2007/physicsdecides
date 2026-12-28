import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { elections } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { notifyRoles } from '../../lib/notifications';
import { eq, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async (user) => {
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
        const body = await getBody(req);
        const [election] = await db.insert(elections).values({
          ...body,
          created_by: user.id,
        }).returning();
        await auditLog({ actorId: user.id, action: 'election_created', affectedRecord: 'elections', affectedRecordId: election.id, metadata: { name: election.name, type: election.type } });
        return json(res, 201, { election });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [before] = await db.select().from(elections).where(eq(elections.id, id));
        const [election] = await db.update(elections).set({ ...body, updated_at: new Date() }).where(eq(elections.id, id)).returning();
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
