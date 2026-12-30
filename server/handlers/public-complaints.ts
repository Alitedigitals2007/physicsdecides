import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { json, handleError } from '../lib/response';
import { complaints, appeals, platformUsers } from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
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
      })
      .from(complaints)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(complaints.created_at));
    return json(res, 200, { complaints: rows });
  } catch (error) {
    await handleError(res, error);
  }
}
