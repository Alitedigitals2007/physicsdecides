import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningSections } from '../../db/schema';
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
          const [section] = await db.select().from(screeningSections).where(eq(screeningSections.id, id));
          if (!section) return json(res, 404, { error: 'Section not found' });
          return json(res, 200, { section });
        }
        const exerciseId = url.searchParams.get('exercise_id');
        const query = exerciseId
          ? db.select().from(screeningSections).where(eq(screeningSections.exercise_id, exerciseId))
          : db.select().from(screeningSections);
        const list = await query.orderBy(asc(screeningSections.order));
        return json(res, 200, { sections: list });
      }

      if (user.role !== 'platform_owner') {
        return json(res, 403, { error: 'Only platform owners can configure the screening sheet' });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        const title = String(body.title ?? '').trim();
        if (!body.exercise_id) return json(res, 400, { error: 'exercise_id required' });
        if (!title) return json(res, 400, { error: 'Section title is required' });
        const [section] = await db.insert(screeningSections).values({
          exercise_id: body.exercise_id,
          template_id: body.template_id || null,
          title,
          description: body.description ? String(body.description) : null,
          order: Number(body.order ?? 0),
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_section_created', affectedRecord: 'screening_sections', affectedRecordId: section.id });
        return json(res, 201, { section });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const payload: Record<string, any> = {};
        if (body.title !== undefined) payload.title = String(body.title).trim();
        if (body.description !== undefined) payload.description = body.description ? String(body.description) : null;
        if (body.order !== undefined) payload.order = Number(body.order);
        const [section] = await db.update(screeningSections).set(payload).where(eq(screeningSections.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'screening_section_updated', affectedRecord: 'screening_sections', affectedRecordId: id });
        return json(res, 200, { section });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningSections).where(eq(screeningSections.id, id));
        await auditLog({ actorId: user.id, action: 'screening_section_deleted', affectedRecord: 'screening_sections', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
