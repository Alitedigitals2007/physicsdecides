import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { complaint_managers, platformUsers, elections } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner'], async (user) => {
      if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'DELETE') {
        return json(res, 405, { error: 'Method not allowed' });
      }
      const url = new URL(req.url!, `http://${req.headers.host}`);

      if (req.method === 'GET') {
        const rows = await db
          .select({
            id: complaint_managers.id,
            user_id: complaint_managers.user_id,
            email: platformUsers.email,
            name: platformUsers.name,
            role: platformUsers.role,
            election_id: complaint_managers.election_id,
            election_name: elections.name,
            assigned_at: complaint_managers.assigned_at,
          })
          .from(complaint_managers)
          .leftJoin(platformUsers, eq(complaint_managers.user_id, platformUsers.id))
          .leftJoin(elections, eq(complaint_managers.election_id, elections.id))
          .orderBy(desc(complaint_managers.assigned_at));
        return json(res, 200, { managers: rows });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const { user_id, election_id } = body;
        if (!user_id) return json(res, 400, { error: 'user_id is required' });
        const [existing] = await db
          .select()
          .from(platformUsers)
          .where(eq(platformUsers.id, user_id));
        if (!existing) return json(res, 404, { error: 'User not found' });
        const [manager] = await db
          .insert(complaint_managers)
          .values({
            user_id,
            election_id: election_id || null,
            assigned_by: user.id,
          })
          .returning();
        await auditLog({
          actorId: user.id,
          action: 'complaint_manager_assigned',
          affectedRecord: 'complaint_managers',
          affectedRecordId: manager.id,
          metadata: { user_id, election_id: election_id || null },
        });
        return json(res, 201, { manager });
      }

      // DELETE
      const id = url.searchParams.get('id') || (url.pathname.split('/').filter(Boolean).pop() || null);
      if (!id) return json(res, 400, { error: 'id is required' });
      await db.delete(complaint_managers).where(eq(complaint_managers.id, id));
      return json(res, 200, { ok: true });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
