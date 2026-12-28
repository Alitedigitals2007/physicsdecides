import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, requireMethod, getBody } from '../lib/response';
import { screeningApplicants, screeningExercises, screeningSubmissions } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'screening_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [applicant] = await db.select().from(screeningApplicants).where(eq(screeningApplicants.id, id));
          if (!applicant) return json(res, 404, { error: 'Applicant not found' });
          return json(res, 200, { applicant });
        }
        const exerciseId = url.searchParams.get('exercise_id');
        const query = exerciseId
          ? db.select().from(screeningApplicants).where(eq(screeningApplicants.exercise_id, exerciseId))
          : db.select().from(screeningApplicants);
        const list = await query.orderBy(desc(screeningApplicants.created_at));
        return json(res, 200, { applicants: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [applicant] = await db.insert(screeningApplicants).values(body).returning();
        await auditLog({ actorId: user.id, action: 'screening_applicant_created', affectedRecord: 'screening_applicants', affectedRecordId: applicant.id });
        return json(res, 201, { applicant });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [applicant] = await db.update(screeningApplicants).set(body).where(eq(screeningApplicants.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'screening_applicant_updated', affectedRecord: 'screening_applicants', affectedRecordId: id });
        return json(res, 200, { applicant });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningApplicants).where(eq(screeningApplicants.id, id));
        await auditLog({ actorId: user.id, action: 'screening_applicant_deleted', affectedRecord: 'screening_applicants', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
