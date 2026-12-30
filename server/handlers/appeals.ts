import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { appeals, complaints } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { notifyRoles, notifyUser } from '../../lib/notifications';
import { complaints as complaintsTable } from '../../db/schema';
import { eq, desc, and, type SQL } from 'drizzle-orm';

const APPEAL_STATUSES = ['open', 'under_review', 'resolved', 'dismissed', 'closed'];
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
            .select({ appeal: appeals, complaint_title: complaints.title })
            .from(appeals)
            .leftJoin(complaints, eq(appeals.complaint_id, complaints.id))
            .where(eq(appeals.id, id));
          if (!row) return json(res, 404, { error: 'Appeal not found' });
          return json(res, 200, { appeal: { ...row.appeal, complaint_title: row.complaint_title } });
        }
        const conditions: SQL[] = [];
        const complaintId = url.searchParams.get('complaint_id');
        const status = url.searchParams.get('status');
        if (complaintId) conditions.push(eq(appeals.complaint_id, complaintId));
        if (status) conditions.push(eq(appeals.status, status));
        const rows = await db
          .select({ appeal: appeals, complaint_title: complaints.title })
          .from(appeals)
          .leftJoin(complaints, eq(appeals.complaint_id, complaints.id))
          .where(conditions.length ? and(...conditions) : undefined)
          .orderBy(desc(appeals.created_at));
        const list = rows.map((r) => ({ ...r.appeal, complaint_title: r.complaint_title }));
        return json(res, 200, { appeals: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const complaintId = typeof body.complaint_id === 'string' ? body.complaint_id : '';
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const description = typeof body.description === 'string' ? body.description.trim() : '';
        if (!complaintId || !title || !description) {
          return json(res, 400, { error: 'complaint_id, title and description are required' });
        }
        const [parent] = await db
          .select({ id: complaints.id })
          .from(complaints)
          .where(eq(complaints.id, complaintId));
        if (!parent) return json(res, 404, { error: 'Complaint not found' });
        const [appeal] = await db
          .insert(appeals)
          .values({ complaint_id: complaintId, title, description })
          .returning();
        await auditLog({
          actorId: user.id,
          action: 'appeal_submitted',
          affectedRecord: 'appeals',
          affectedRecordId: appeal.id,
          metadata: { complaint_id: complaintId },
        });
        await notifyRoles(
          ['platform_owner'],
          { title: 'New appeal submitted', message: title, type: 'appeal' },
          { excludeUserId: user.id }
        );
        return json(res, 201, { appeal });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const updates: Partial<typeof appeals.$inferInsert> = {};
        for (const key of ['title', 'description', 'decision'] as const) {
          if (typeof body[key] === 'string') updates[key] = body[key];
        }
        if (body.status !== undefined) {
          if (!APPEAL_STATUSES.includes(body.status)) {
            return json(res, 400, { error: `status must be one of: ${APPEAL_STATUSES.join(', ')}` });
          }
          updates.status = body.status;
          updates.resolved_at = CLOSED_STATUSES.includes(body.status) ? new Date() : null;
        }
        if (Object.keys(updates).length === 0) {
          return json(res, 400, { error: 'No valid fields to update' });
        }
        const [appeal] = await db
          .update(appeals)
          .set(updates)
          .where(eq(appeals.id, id))
          .returning();
        if (!appeal) return json(res, 404, { error: 'Appeal not found' });
        await auditLog({
          actorId: user.id,
          action: 'appeal_updated',
          affectedRecord: 'appeals',
          affectedRecordId: id,
          metadata: { fields: Object.keys(updates), status: appeal.status },
        });
        if (updates.status) {
          const [parent] = await db
            .select({ submitted_by: complaintsTable.submitted_by })
            .from(complaintsTable)
            .where(eq(complaintsTable.id, appeal.complaint_id));
          if (parent?.submitted_by && parent.submitted_by !== user.id) {
            await notifyUser(parent.submitted_by, {
              title: `Appeal status: ${appeal.status}`,
              message: `Your appeal "${appeal.title}" is now ${appeal.status}.`,
              type: 'appeal',
            });
          }
        }
        return json(res, 200, { appeal });
      }

      // DELETE an appeal by id
      if (req.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (!id) return json(res, 400, { error: 'id is required' });
        await db.delete(appeals).where(eq(appeals.id, id)).returning();
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}