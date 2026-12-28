import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, requireMethod, getBody } from '../lib/response';
import { screeningAssessments, screeningSubmissions } from '../../db/schema';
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
          const [assessment] = await db.select().from(screeningAssessments).where(eq(screeningAssessments.id, id));
          if (!assessment) return json(res, 404, { error: 'Assessment not found' });
          return json(res, 200, { assessment });
        }
        const submissionId = url.searchParams.get('submission_id');
        const query = submissionId
          ? db.select().from(screeningAssessments).where(eq(screeningAssessments.submission_id, submissionId))
          : db.select().from(screeningAssessments);
        const list = await query.orderBy(desc(screeningAssessments.created_at));
        return json(res, 200, { assessments: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [assessment] = await db.insert(screeningAssessments).values({
          ...body,
          officer_id: user.id,
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_assessment_created', affectedRecord: 'screening_assessments', affectedRecordId: assessment.id });
        return json(res, 201, { assessment });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [assessment] = await db.update(screeningAssessments)
          .set({ ...body, updated_at: new Date() })
          .where(eq(screeningAssessments.id, id))
          .returning();
        await auditLog({ actorId: user.id, action: 'screening_assessment_updated', affectedRecord: 'screening_assessments', affectedRecordId: id, metadata: { fields: Object.keys(body) } });
        return json(res, 200, { assessment });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningAssessments).where(eq(screeningAssessments.id, id));
        await auditLog({ actorId: user.id, action: 'screening_assessment_deleted', affectedRecord: 'screening_assessments', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
