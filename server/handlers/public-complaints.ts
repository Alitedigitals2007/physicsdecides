import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { complaints, appeals, platformUsers } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, and, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') {
      // POST: submit a new complaint (authenticated platform user)
      if (req.method === 'POST') {
        await withAuth(req, res, ['platform_owner', 'election_officer', 'screening_officer'], async (user) => {
          const body = await getBody(req);
          const { title, description, category, election_id } = body;
          if (!title || !description) {
            return json(res, 400, { error: 'title and description are required' });
          }
          const [complaint] = await db
            .insert(complaints)
            .values({
              title,
              description,
              category: category || 'general',
              election_id: election_id || null,
              submitted_by: user.id,
            })
            .returning();
          await auditLog({
            actorId: user.id,
            action: 'complaint_submitted',
            affectedRecord: 'complaints',
            affectedRecordId: complaint.id,
            metadata: { title, category, election_id: complaint.election_id },
          });
          return json(res, 201, { complaint });
        });
        return;
      }

      if (req.method === 'DELETE' && req.url) {
        // Admin/manager remove complaint
        const url = new URL(req.url, `http://${req.headers.host}`);
        const id = url.searchParams.get('id');
        if (!id) return json(res, 400, { error: 'id is required' });
        await withAuth(req, res, ['platform_owner', 'election_officer'], async (_user) => {
          await db.delete(complaints).where(eq(complaints.id, id));
          return json(res, 200, { ok: true });
        });
        return;
      }

      return json(res, 405, { error: 'Method not allowed' });
    }

    const url = new URL(req.url!, `http://${req.headers.host}`);
    const id = url.searchParams.get('id');
    const electionId = url.searchParams.get('election_id');
    const status = url.searchParams.get('status');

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
      const appealList = await db
        .select()
        .from(appeals)
        .where(eq(appeals.complaint_id, id))
        .orderBy(desc(appeals.created_at));
      return json(res, 200, {
        complaint: {
          ...row.complaint,
          submitted_by_name: row.submitted_by_name,
          submitted_by_email: row.submitted_by_email,
        },
        appeals: appealList,
      });
    }

    const conditions: any[] = [];
    if (electionId) conditions.push(eq(complaints.election_id, electionId));
    if (status) conditions.push(eq(complaints.status, status));
    const rows = await db
      .select({
        id: complaints.id,
        election_id: complaints.election_id,
        title: complaints.title,
        description: complaints.description,
        category: complaints.category,
        status: complaints.status,
        decision: complaints.decision,
        decision_reason: complaints.decision_reason,
        created_at: complaints.created_at,
        resolved_at: complaints.resolved_at,
        submitted_by_name: platformUsers.name,
        submitted_by_email: platformUsers.email,
      })
      .from(complaints)
      .leftJoin(platformUsers, eq(complaints.submitted_by, platformUsers.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(complaints.created_at));
    return json(res, 200, { complaints: rows });
  } catch (error) {
    await handleError(res, error);
  }
}