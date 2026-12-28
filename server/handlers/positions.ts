import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { positions } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [position] = await db.select().from(positions).where(eq(positions.id, id));
          if (!position) return json(res, 404, { error: 'Position not found' });
          return json(res, 200, { position });
        }
        const electionId = url.searchParams.get('election_id');
        const query = electionId
          ? db.select().from(positions).where(eq(positions.election_id, electionId))
          : db.select().from(positions);
        const list = await query.orderBy(desc(positions.created_at));
        return json(res, 200, { positions: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [position] = await db.insert(positions).values(body).returning();
        await auditLog({ actorId: user.id, action: 'position_created', affectedRecord: 'positions', affectedRecordId: position.id, metadata: { name: position.name, election_id: position.election_id } });
        return json(res, 201, { position });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [position] = await db.update(positions).set({ ...body, updated_at: new Date() }).where(eq(positions.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'position_updated', affectedRecord: 'positions', affectedRecordId: id, metadata: { fields: Object.keys(body) } });
        return json(res, 200, { position });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(positions).where(eq(positions.id, id));
        await auditLog({ actorId: user.id, action: 'position_deleted', affectedRecord: 'positions', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
