import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { voters } from '../../db/schema';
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
          const [voter] = await db.select().from(voters).where(eq(voters.id, id));
          if (!voter) return json(res, 404, { error: 'Voter not found' });
          return json(res, 200, { voter });
        }
        const electionId = url.searchParams.get('election_id');
        const query = electionId
          ? db.select().from(voters).where(eq(voters.election_id, electionId))
          : db.select().from(voters);
        const list = await query.orderBy(desc(voters.created_at));
        return json(res, 200, { voters: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [voter] = await db.insert(voters).values(body).returning();
        await auditLog({ actorId: user.id, action: 'voter_created', affectedRecord: 'voters', affectedRecordId: voter.id, metadata: { election_id: voter.election_id } });
        return json(res, 201, { voter });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [voter] = await db.update(voters).set({ ...body, updated_at: new Date() }).where(eq(voters.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'voter_updated', affectedRecord: 'voters', affectedRecordId: id, metadata: { fields: Object.keys(body) } });
        return json(res, 200, { voter });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(voters).where(eq(voters.id, id));
        await auditLog({ actorId: user.id, action: 'voter_deleted', affectedRecord: 'voters', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
