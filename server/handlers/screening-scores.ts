import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningScores } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'screening_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [score] = await db.select().from(screeningScores).where(eq(screeningScores.id, id));
          if (!score) return json(res, 404, { error: 'Score not found' });
          return json(res, 200, { score });
        }
        const assessmentId = url.searchParams.get('assessment_id');
        const query = assessmentId
          ? db.select().from(screeningScores).where(eq(screeningScores.assessment_id, assessmentId))
          : db.select().from(screeningScores);
        const list = await query;
        return json(res, 200, { scores: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        if (!body.assessment_id || !body.field_id || body.score === undefined) {
          return json(res, 400, { error: 'assessment_id, field_id and score required' });
        }
        const [score] = await db.insert(screeningScores).values(body).returning();
        await auditLog({ actorId: user.id, action: 'screening_score_saved', affectedRecord: 'screening_scores', affectedRecordId: score.id });
        return json(res, 201, { score });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [score] = await db.update(screeningScores).set(body).where(eq(screeningScores.id, id)).returning();
        return json(res, 200, { score });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningScores).where(eq(screeningScores.id, id));
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
