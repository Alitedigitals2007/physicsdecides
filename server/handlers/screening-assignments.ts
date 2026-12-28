import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningAssignments } from '../../db/schema';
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
          const [assignment] = await db.select().from(screeningAssignments).where(eq(screeningAssignments.id, id));
          if (!assignment) return json(res, 404, { error: 'Assignment not found' });
          return json(res, 200, { assignment });
        }
        const applicantId = url.searchParams.get('applicant_id');
        const officerId = url.searchParams.get('officer_id');
        let list;
        if (applicantId) {
          list = await db.select().from(screeningAssignments).where(eq(screeningAssignments.applicant_id, applicantId));
        } else if (officerId) {
          list = await db.select().from(screeningAssignments).where(eq(screeningAssignments.officer_id, officerId));
        } else {
          list = await db.select().from(screeningAssignments);
        }
        return json(res, 200, { assignments: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        if (!body.applicant_id || !body.officer_id) {
          return json(res, 400, { error: 'applicant_id and officer_id required' });
        }
        const [assignment] = await db.insert(screeningAssignments).values(body).returning();
        await auditLog({ actorId: user.id, action: 'screening_assignment_created', affectedRecord: 'screening_assignments', affectedRecordId: assignment.id, metadata: { applicant_id: body.applicant_id, officer_id: body.officer_id } });
        return json(res, 201, { assignment });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningAssignments).where(eq(screeningAssignments.id, id));
        await auditLog({ actorId: user.id, action: 'screening_assignment_deleted', affectedRecord: 'screening_assignments', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
