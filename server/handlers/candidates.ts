import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { candidates } from '../../db/schema';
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
          const [candidate] = await db.select().from(candidates).where(eq(candidates.id, id));
          if (!candidate) return json(res, 404, { error: 'Candidate not found' });
          return json(res, 200, { candidate });
        }
        const positionId = url.searchParams.get('position_id');
        const electionId = url.searchParams.get('election_id');
        let query: any = db.select().from(candidates);
        if (positionId) query = db.select().from(candidates).where(eq(candidates.position_id, positionId));
        else if (electionId) query = db.select().from(candidates).where(eq(candidates.election_id, electionId));
        const list = await query.orderBy(desc(candidates.created_at));
        return json(res, 200, { candidates: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [candidate] = await db.insert(candidates).values(body).returning();
        await auditLog({ actorId: user.id, action: 'candidate_created', affectedRecord: 'candidates', affectedRecordId: candidate.id, metadata: { name: candidate.full_name, election_id: candidate.election_id } });
        return json(res, 201, { candidate });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [candidate] = await db.update(candidates).set({ ...body, updated_at: new Date() }).where(eq(candidates.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'candidate_updated', affectedRecord: 'candidates', affectedRecordId: id, metadata: { fields: Object.keys(body) } });
        return json(res, 200, { candidate });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(candidates).where(eq(candidates.id, id));
        await auditLog({ actorId: user.id, action: 'candidate_deleted', affectedRecord: 'candidates', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
