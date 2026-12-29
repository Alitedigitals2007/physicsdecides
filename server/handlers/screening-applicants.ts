import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningApplicants, screeningSubmissions } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, desc } from 'drizzle-orm';

function normalizeSubmissionData(body: Record<string, any>, existing: Record<string, any> = {}) {
  const incoming =
    body.submission_data && typeof body.submission_data === 'object' ? body.submission_data : {};
  const merged: Record<string, any> = { ...existing, ...incoming };
  const topLevel: Array<[string, string[]]> = [
    ['position', ['position', 'position_name', 'position_applied_for']],
    ['biography', ['biography', 'bio']],
    ['manifesto', ['manifesto']],
    ['details', ['details', 'candidate_details', 'notes']],
    ['level', ['level']],
    ['class_group', ['class_group']],
    ['departmental_identifier', ['departmental_identifier']],
  ];
  for (const [target, keys] of topLevel) {
    for (const key of keys) {
      if (body[key] !== undefined) {
        merged[target] = body[key] === null ? '' : String(body[key]);
        break;
      }
    }
  }
  if (body.photo_url !== undefined) {
    if (!body.photo_url) {
      delete merged.photo_url;
    } else {
      const url = String(body.photo_url);
      if (url.length > 2_500_000) throw new Error('Photo is too large. Please choose a smaller image.');
      if (!/^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(url)) {
        throw new Error('Photo must be an image URL or uploaded image');
      }
      merged.photo_url = url;
    }
  }
  return merged;
}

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

      if (user.role !== 'platform_owner') {
        return json(res, 403, { error: 'Only platform owners can manage applicants' });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        if (!body.exercise_id) return json(res, 400, { error: 'exercise_id required' });
        const full_name = String(body.full_name ?? '').trim();
        const email = String(body.email ?? '').trim().toLowerCase();
        if (!full_name) return json(res, 400, { error: 'Applicant name is required' });
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json(res, 400, { error: 'A valid email address is required' });
        }
        const submissionData = normalizeSubmissionData(body);
        const [applicant] = await db.insert(screeningApplicants).values({
          exercise_id: body.exercise_id,
          full_name,
          email,
          departmental_identifier:
            String(body.departmental_identifier ?? '').trim() || email.split('@')[0],
          submission_data: submissionData,
        }).returning();
        const [submission] = await db.insert(screeningSubmissions).values({
          applicant_id: applicant.id,
          submission_data: submissionData,
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_applicant_created', affectedRecord: 'screening_applicants', affectedRecordId: applicant.id });
        return json(res, 201, { applicant, submission });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const [existing] = await db.select().from(screeningApplicants).where(eq(screeningApplicants.id, id));
        if (!existing) return json(res, 404, { error: 'Applicant not found' });
        const payload: Record<string, any> = {};
        if (body.full_name !== undefined) payload.full_name = String(body.full_name).trim();
        if (body.email !== undefined) payload.email = String(body.email).trim().toLowerCase();
        if (body.departmental_identifier !== undefined) {
          payload.departmental_identifier = String(body.departmental_identifier).trim();
        }
        let submissionData = existing.submission_data || {};
        if (
          'submission_data' in body ||
          'photo_url' in body ||
          'position' in body ||
          'position_name' in body ||
          'position_applied_for' in body ||
          'biography' in body ||
          'bio' in body ||
          'manifesto' in body ||
          'details' in body ||
          'candidate_details' in body ||
          'notes' in body
        ) {
          submissionData = normalizeSubmissionData(body, submissionData);
          payload.submission_data = submissionData;
        }
        const [applicant] = await db.update(screeningApplicants).set(payload).where(eq(screeningApplicants.id, id)).returning();
        if (payload.submission_data) {
          const submissions = await db
            .select()
            .from(screeningSubmissions)
            .where(eq(screeningSubmissions.applicant_id, id))
            .orderBy(desc(screeningSubmissions.submitted_at));
          if (submissions[0]) {
            await db
              .update(screeningSubmissions)
              .set({ submission_data: submissionData })
              .where(eq(screeningSubmissions.id, submissions[0].id));
          }
        }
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
