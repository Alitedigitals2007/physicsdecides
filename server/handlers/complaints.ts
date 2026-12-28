import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { complaints, platformUsers } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { notifyRoles, notifyUser } from '../../lib/notifications';
import { eq, desc, and, type SQL } from 'drizzle-orm';

const COMPLAINT_STATUSES = ['open', 'investigating', 'resolved', 'dismissed', 'closed'];
const CLOSED_STATUSES = ['resolved', 'dismissed', 'closed'];

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer', 'screening_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [row] = await db
            .select({
              complaint: complaints,
              submitted_by_name: platformUsers.name,
              submitted_by_email: platformUsers.email,
            })
            .from(complaints)
            .leftJoin(platformUsers, eq(complaints.submitted_by, platformUsers.id))
            .where(eq(complaints.id, id));
          if (!row) return json(res, 404, { error: 'Complaint not found' });
          return json(res, 200, {
            complaint: {
              ...row.complaint,
              submitted_by_name: row.submitted_by_name,
              submitted_by_email: row.submitted_by_email,
            },
          });
        }
        const conditions: SQL[] = [];
        const electionId = url.searchParams.get('election_id');
        const screeningExerciseId = url.searchParams.get('screening_exercise_id');
        const status = url.searchParams.get('status');
        if (electionId) conditions.push(eq(complaints.election_id, electionId));
        if (screeningExerciseId) conditions.push(eq(complaints.screening_exercise_id, screeningExerciseId));
        if (status) conditions.push(eq(complaints.status, status));
        const rows = await db
          .select({
            complaint: complaints,
            submitted_by_name: platformUsers.name,
            submitted_by_email: platformUsers.email,
          })
          .from(complaints)
          .leftJoin(platformUsers, eq(complaints.submitted_by, platformUsers.id))
          .where(conditions.length ? and(...conditions) : undefined)
          .orderBy(desc(complaints.created_at));
        const list = rows.map((r) => ({
          ...r.complaint,
          submitted_by_name: r.submitted_by_name,
          submitted_by_email: r.submitted_by_email,
        }));
        return json(res, 200, { complaints: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const description = typeof body.description === 'string' ? body.description.trim() : '';
        const category =
          typeof body.category === 'string' && body.category.trim() ? body.category.trim() : 'general';
        if (!title || !description) {
          return json(res, 400, { error: 'title and description are required' });
        }
        const [complaint] = await db
          .insert(complaints)
          .values({
            title,
            description,
            category,
            election_id: body.election_id || null,
            screening_exercise_id: body.screening_exercise_id || null,
            submitted_by: user.id,
          })
          .returning();
        await auditLog({
          actorId: user.id,
          action: 'complaint_submitted',
          affectedRecord: 'complaints',
          affectedRecordId: complaint.id,
          metadata: {
            election_id: complaint.election_id,
            screening_exercise_id: complaint.screening_exercise_id,
            category: complaint.category,
          },
        });
        await notifyRoles(
          ['platform_owner'],
          {
            title: 'New complaint submitted',
            message: `${complaint.title} (${complaint.category})`,
            type: 'complaint',
          },
          { excludeUserId: user.id }
        );
        return json(res, 201, { complaint });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const updates: Partial<typeof complaints.$inferInsert> = {};
        for (const key of ['title', 'description', 'category', 'decision', 'decision_reason'] as const) {
          if (typeof body[key] === 'string') updates[key] = body[key];
        }
        if ('election_id' in body) updates.election_id = body.election_id || null;
        if ('screening_exercise_id' in body) {
          updates.screening_exercise_id = body.screening_exercise_id || null;
        }
        if (body.status !== undefined) {
          if (!COMPLAINT_STATUSES.includes(body.status)) {
            return json(res, 400, { error: `status must be one of: ${COMPLAINT_STATUSES.join(', ')}` });
          }
          updates.status = body.status;
          updates.resolved_at = CLOSED_STATUSES.includes(body.status) ? new Date() : null;
        }
        if (Object.keys(updates).length === 0) {
          return json(res, 400, { error: 'No valid fields to update' });
        }
        const [complaint] = await db
          .update(complaints)
          .set(updates)
          .where(eq(complaints.id, id))
          .returning();
        if (!complaint) return json(res, 404, { error: 'Complaint not found' });
        await auditLog({
          actorId: user.id,
          action: 'complaint_updated',
          affectedRecord: 'complaints',
          affectedRecordId: id,
          metadata: { fields: Object.keys(updates), status: complaint.status },
        });
        if (updates.status && complaint.submitted_by && complaint.submitted_by !== user.id) {
          await notifyUser(complaint.submitted_by, {
            title: `Complaint status: ${complaint.status}`,
            message: `Your complaint "${complaint.title}" is now ${complaint.status}.`,
            type: 'complaint',
          });
        }
        return json(res, 200, { complaint });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
