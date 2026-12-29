import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import {
  screeningResults,
  screeningApplicants,
  screeningSubmissions,
  screeningAssessments,
  screeningScores,
  screeningExercises,
} from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { notifyRoles } from '../../lib/notifications';
import { eq, inArray, and } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'screening_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [result] = await db.select().from(screeningResults).where(eq(screeningResults.id, id));
          if (!result) return json(res, 404, { error: 'Result not found' });
          return json(res, 200, { result });
        }
        const exerciseId = url.searchParams.get('exercise_id');
        const query = exerciseId
          ? db.select().from(screeningResults).where(eq(screeningResults.exercise_id, exerciseId))
          : db.select().from(screeningResults);
        const list = await query;
        return json(res, 200, { results: list });
      }

      if (req.method === 'POST') {
        if (user.role !== 'platform_owner') {
          return json(res, 403, { error: 'Only platform owners can compute or publish screening results' });
        }
        const body = await getBody(req);

        if (body.action === 'compute') {
          const exerciseId = body.exercise_id;
          if (!exerciseId) return json(res, 400, { error: 'exercise_id required' });
          const applicants = await db
            .select()
            .from(screeningApplicants)
            .where(eq(screeningApplicants.exercise_id, exerciseId));
          for (const applicant of applicants) {
            const submissions = await db
              .select()
              .from(screeningSubmissions)
              .where(eq(screeningSubmissions.applicant_id, applicant.id));
            const submissionIds = submissions.map((s) => s.id);
            const assessments = submissionIds.length
              ? await db
                  .select()
                  .from(screeningAssessments)
                  .where(and(inArray(screeningAssessments.submission_id, submissionIds), eq(screeningAssessments.is_draft, false)))
              : [];
            let totalScore = 0;
            let reviewerCount = 0;
            for (const assessment of assessments) {
              const scores = await db
                .select()
                .from(screeningScores)
                .where(eq(screeningScores.assessment_id, assessment.id));
              if (scores.length === 0) continue;
              const sum = scores.reduce((acc, s) => acc + Number(s.score), 0);
              totalScore += sum;
              reviewerCount += 1;
            }
            const avg = reviewerCount > 0 ? totalScore / reviewerCount : 0;
            const [existing] = await db
              .select()
              .from(screeningResults)
              .where(eq(screeningResults.applicant_id, applicant.id));
            if (existing) {
              await db
                .update(screeningResults)
                .set({ total_score: avg.toFixed(2) })
                .where(eq(screeningResults.id, existing.id));
            } else {
              await db.insert(screeningResults).values({
                applicant_id: applicant.id,
                exercise_id: exerciseId,
                total_score: avg.toFixed(2),
                state: 'draft',
              });
            }
          }
          await auditLog({ actorId: user.id, action: 'screening_results_computed', affectedRecord: 'screening_exercises', affectedRecordId: exerciseId });
          const results = await db.select().from(screeningResults).where(eq(screeningResults.exercise_id, exerciseId));
          return json(res, 200, { results });
        }

        if (body.action === 'approve') {
          if (!body.result_id) return json(res, 400, { error: 'result_id required' });
          const [result] = await db
            .update(screeningResults)
            .set({ state: 'approved' })
            .where(eq(screeningResults.id, body.result_id))
            .returning();
          await auditLog({ actorId: user.id, action: 'screening_result_approved', affectedRecord: 'screening_results', affectedRecordId: body.result_id });
          return json(res, 200, { result });
        }

        if (body.action === 'publish') {
          const exerciseId = body.exercise_id;
          if (!exerciseId) return json(res, 400, { error: 'exercise_id required' });
          const results = await db
            .select()
            .from(screeningResults)
            .where(eq(screeningResults.exercise_id, exerciseId));
          const updated = [];
          for (const r of results) {
            if (r.state !== 'approved') continue;
            const [row] = await db
              .update(screeningResults)
              .set({ state: 'published', published_at: new Date() })
              .where(eq(screeningResults.id, r.id))
              .returning();
            updated.push(row);
          }
          await db
            .update(screeningExercises)
            .set({ state: 'published', updated_at: new Date() })
            .where(eq(screeningExercises.id, exerciseId));
          await auditLog({ actorId: user.id, action: 'screening_results_published', affectedRecord: 'screening_exercises', affectedRecordId: exerciseId, metadata: { count: updated.length } });
          await notifyRoles(
            ['platform_owner', 'screening_officer'],
            {
              title: 'Screening results published',
              message: `${updated.length} result(s) published.`,
              type: 'screening',
            },
            { excludeUserId: user.id }
          );
          return json(res, 200, { published: updated });
        }

        if (body.action === 'close') {
          const exerciseId = body.exercise_id;
          if (!exerciseId) return json(res, 400, { error: 'exercise_id required' });
          const [exercise] = await db
            .update(screeningExercises)
            .set({ state: 'under_review', updated_at: new Date() })
            .where(eq(screeningExercises.id, exerciseId))
            .returning();
          await auditLog({ actorId: user.id, action: 'screening_closed', affectedRecord: 'screening_exercises', affectedRecordId: exerciseId });
          return json(res, 200, { exercise });
        }

        return json(res, 400, { error: 'Unknown action' });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
