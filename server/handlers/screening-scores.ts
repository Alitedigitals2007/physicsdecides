import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningAssessments, screeningFields, screeningScores } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { and, eq } from 'drizzle-orm';

async function assertAssessmentAccess(assessmentId: string, user: { id: string; role: string }) {
  const [assessment] = await db
    .select()
    .from(screeningAssessments)
    .where(eq(screeningAssessments.id, assessmentId));
  if (!assessment) return { error: 'Assessment not found', status: 404, assessment: null };
  if (user.role !== 'platform_owner' && assessment.officer_id !== user.id) {
    return { error: 'You can only score your own assessments', status: 403, assessment: null };
  }
  return { error: null, status: 200, assessment };
}

async function validateScoreValue(fieldId: string, rawScore: unknown) {
  const fieldIdStr = String(fieldId || '');
  if (!fieldIdStr) return { error: 'field_id required', max: null };
  const [field] = await db.select().from(screeningFields).where(eq(screeningFields.id, fieldIdStr));
  if (!field) return { error: 'Criterion not found', max: null };
  const score = Number(rawScore);
  if (!Number.isFinite(score) || score < 0) {
    return { error: 'Score must be a non-negative number', max: field.max_score ? Number(field.max_score) : null };
  }
  const max = field.max_score !== null && field.max_score !== undefined ? Number(field.max_score) : null;
  if (max !== null && score > max) {
    return { error: `Score cannot exceed the maximum of ${max} for ${field.name}`, max };
  }
  return { error: null, max };
}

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
        const body = await getBody<Record<string, any>>(req);
        if (!body.assessment_id || !body.field_id || body.score === undefined) {
          return json(res, 400, { error: 'assessment_id, field_id and score required' });
        }
        const access = await assertAssessmentAccess(body.assessment_id, user);
        if (access.error) return json(res, access.status, { error: access.error });
        const validation = await validateScoreValue(body.field_id, body.score);
        if (validation.error) return json(res, 400, { error: validation.error });
        const [existing] = await db
          .select()
          .from(screeningScores)
          .where(
            and(
              eq(screeningScores.assessment_id, body.assessment_id),
              eq(screeningScores.field_id, body.field_id)
            )
          );
        if (existing) {
          const [score] = await db
            .update(screeningScores)
            .set({ score: String(Number(body.score)), comment: body.comment ?? existing.comment ?? null })
            .where(eq(screeningScores.id, existing.id))
            .returning();
          await auditLog({ actorId: user.id, action: 'screening_score_saved', affectedRecord: 'screening_scores', affectedRecordId: score.id });
          return json(res, 200, { score });
        }
        const [score] = await db.insert(screeningScores).values({
          assessment_id: body.assessment_id,
          field_id: body.field_id,
          score: String(Number(body.score)),
          comment: body.comment ? String(body.comment) : null,
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_score_saved', affectedRecord: 'screening_scores', affectedRecordId: score.id });
        return json(res, 201, { score });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const [existing] = await db.select().from(screeningScores).where(eq(screeningScores.id, id));
        if (!existing) return json(res, 404, { error: 'Score not found' });
        const access = await assertAssessmentAccess(existing.assessment_id, user);
        if (access.error) return json(res, access.status, { error: access.error });
        const payload: Record<string, any> = {};
        if ('score' in body) {
          const validation = await validateScoreValue(existing.field_id, body.score);
          if (validation.error) return json(res, 400, { error: validation.error });
          payload.score = String(Number(body.score));
        }
        if ('comment' in body) payload.comment = body.comment ? String(body.comment) : null;
        const [score] = await db.update(screeningScores).set(payload).where(eq(screeningScores.id, id)).returning();
        return json(res, 200, { score });
      }

      if (req.method === 'DELETE' && id) {
        const [existing] = await db.select().from(screeningScores).where(eq(screeningScores.id, id));
        if (!existing) return json(res, 404, { error: 'Score not found' });
        const access = await assertAssessmentAccess(existing.assessment_id, user);
        if (access.error) return json(res, access.status, { error: access.error });
        await db.delete(screeningScores).where(eq(screeningScores.id, id));
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
