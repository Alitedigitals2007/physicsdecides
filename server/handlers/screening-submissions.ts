import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningApplicants, screeningSubmissions } from '../../db/schema';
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
          const [submission] = await db.select().from(screeningSubmissions).where(eq(screeningSubmissions.id, id));
          if (!submission) return json(res, 404, { error: 'Submission not found' });
          return json(res, 200, { submission });
        }
        const applicantId = url.searchParams.get('applicant_id');
        const list = applicantId
          ? await db.select().from(screeningSubmissions).where(eq(screeningSubmissions.applicant_id, applicantId))
          : await db.select().from(screeningSubmissions);
        return json(res, 200, { submissions: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        if (!body.applicant_id) return json(res, 400, { error: 'applicant_id required' });
        const [applicant] = await db.select().from(screeningApplicants).where(eq(screeningApplicants.id, body.applicant_id));
        if (!applicant) return json(res, 404, { error: 'Applicant not found' });
        const [existing] = await db
          .select()
          .from(screeningSubmissions)
          .where(eq(screeningSubmissions.applicant_id, body.applicant_id));
        if (existing) {
          return json(res, 200, { submission: existing, existed: true });
        }
        const submissionData =
          body.submission_data && typeof body.submission_data === 'object'
            ? body.submission_data
            : applicant.submission_data || {};
        const [submission] = await db.insert(screeningSubmissions).values({
          applicant_id: body.applicant_id,
          submission_data: submissionData,
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_submission_created', affectedRecord: 'screening_submissions', affectedRecordId: submission.id, metadata: { applicant_id: body.applicant_id } });
        return json(res, 201, { submission });
      }

      if (user.role !== 'platform_owner') {
        return json(res, 403, { error: 'Only platform owners can remove submissions' });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningSubmissions).where(eq(screeningSubmissions.id, id));
        await auditLog({ actorId: user.id, action: 'screening_submission_deleted', affectedRecord: 'screening_submissions', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
