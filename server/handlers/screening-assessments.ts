import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningAssessments, screeningSubmissions } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { and, desc, eq } from 'drizzle-orm';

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
          if (user.role !== 'platform_owner' && assessment.officer_id !== user.id) {
            return json(res, 403, { error: 'You can only view your own assessments' });
          }
          return json(res, 200, { assessment });
        }
        const submissionId = url.searchParams.get('submission_id');
        const filters = [];
        if (submissionId) filters.push(eq(screeningAssessments.submission_id, submissionId));
        if (user.role !== 'platform_owner') filters.push(eq(screeningAssessments.officer_id, user.id));
        const query = filters.length
          ? db.select().from(screeningAssessments).where(filters.length === 1 ? filters[0] : and(...filters))
          : db.select().from(screeningAssessments);
        const list = await query.orderBy(desc(screeningAssessments.created_at));
        return json(res, 200, { assessments: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        if (!body.submission_id) return json(res, 400, { error: 'submission_id required' });
        const [submission] = await db.select().from(screeningSubmissions).where(eq(screeningSubmissions.id, body.submission_id));
        if (!submission) return json(res, 404, { error: 'Submission not found' });
        const [existing] = await db
          .select()
          .from(screeningAssessments)
          .where(
            and(
              eq(screeningAssessments.submission_id, body.submission_id),
              eq(screeningAssessments.officer_id, user.id)
            )
          );
        if (existing) return json(res, 200, { assessment: existing, existed: true });
        const [assessment] = await db.insert(screeningAssessments).values({
          submission_id: body.submission_id,
          officer_id: user.id,
          is_draft: body.is_draft !== false,
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_assessment_created', affectedRecord: 'screening_assessments', affectedRecordId: assessment.id });
        return json(res, 201, { assessment });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const [existing] = await db.select().from(screeningAssessments).where(eq(screeningAssessments.id, id));
        if (!existing) return json(res, 404, { error: 'Assessment not found' });
        if (user.role !== 'platform_owner' && existing.officer_id !== user.id) {
          return json(res, 403, { error: 'You can only update your own assessments' });
        }
        const payload: Record<string, any> = { updated_at: new Date() };
        if ('is_draft' in body) {
          payload.is_draft = body.is_draft !== false;
          if (!payload.is_draft) payload.submitted_at = new Date();
        }
        const [assessment] = await db.update(screeningAssessments)
          .set(payload)
          .where(eq(screeningAssessments.id, id))
          .returning();
        await auditLog({ actorId: user.id, action: 'screening_assessment_updated', affectedRecord: 'screening_assessments', affectedRecordId: id, metadata: { fields: Object.keys(payload) } });
        return json(res, 200, { assessment });
      }

      if (req.method === 'DELETE' && id) {
        const [existing] = await db.select().from(screeningAssessments).where(eq(screeningAssessments.id, id));
        if (!existing) return json(res, 404, { error: 'Assessment not found' });
        if (user.role !== 'platform_owner' && existing.officer_id !== user.id) {
          return json(res, 403, { error: 'You can only delete your own assessments' });
        }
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
