import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningFields } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, asc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'screening_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [field] = await db.select().from(screeningFields).where(eq(screeningFields.id, id));
          if (!field) return json(res, 404, { error: 'Field not found' });
          return json(res, 200, { field });
        }
        const sectionId = url.searchParams.get('section_id');
        const query = sectionId
          ? db.select().from(screeningFields).where(eq(screeningFields.section_id, sectionId))
          : db.select().from(screeningFields);
        const list = await query.orderBy(asc(screeningFields.order));
        return json(res, 200, { fields: list });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [field] = await db.insert(screeningFields).values(body).returning();
        await auditLog({ actorId: user.id, action: 'screening_field_created', affectedRecord: 'screening_fields', affectedRecordId: field.id });
        return json(res, 201, { field });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [field] = await db.update(screeningFields).set(body).where(eq(screeningFields.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'screening_field_updated', affectedRecord: 'screening_fields', affectedRecordId: id });
        return json(res, 200, { field });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningFields).where(eq(screeningFields.id, id));
        await auditLog({ actorId: user.id, action: 'screening_field_deleted', affectedRecord: 'screening_fields', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
