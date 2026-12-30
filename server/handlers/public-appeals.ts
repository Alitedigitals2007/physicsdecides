import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { json, handleError } from '../lib/response';
import { appeals, complaints } from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const id = url.searchParams.get('id');

    if (id) {
      const [row] = await db
        .select({
          appeal: appeals,
          complaint_title: complaints.title,
        })
        .from(appeals)
        .leftJoin(complaints, eq(appeals.complaint_id, complaints.id))
        .where(eq(appeals.id, id));
      if (!row) return json(res, 404, { error: 'Appeal not found' });
      return json(res, 200, {
        appeal: { ...row.appeal, complaint_title: row.complaint_title },
      });
    }

    const rows = await db
      .select({
        appeal: appeals,
        complaint_title: complaints.title,
      })
      .from(appeals)
      .leftJoin(complaints, eq(appeals.complaint_id, complaints.id))
      .orderBy(desc(appeals.created_at));
    const list = rows.map((r) => ({ ...r.appeal, complaint_title: r.complaint_title }));
    return json(res, 200, { appeals: list });
  } catch (error) {
    await handleError(res, error);
  }
}
