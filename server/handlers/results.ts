import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, requireMethod, getBody } from '../lib/response';
import { certifiedResults, elections } from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async () => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [result] = await db.select().from(certifiedResults).where(eq(certifiedResults.id, id));
          if (!result) return json(res, 404, { error: 'Result not found' });
          return json(res, 200, { result });
        }
        const electionId = url.searchParams.get('election_id');
        const query = electionId
          ? db.select().from(certifiedResults).where(eq(certifiedResults.election_id, electionId))
          : db.select().from(certifiedResults);
        const list = await query.orderBy(desc(certifiedResults.created_at));
        return json(res, 200, { results: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [result] = await db.insert(certifiedResults).values(body).returning();
        return json(res, 201, { result });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [result] = await db.update(certifiedResults).set(body).where(eq(certifiedResults.id, id)).returning();
        return json(res, 200, { result });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
