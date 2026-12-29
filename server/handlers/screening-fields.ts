import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningFields, screeningSections } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, asc } from 'drizzle-orm';

const FIELD_TYPES = ['number', 'score', 'text', 'textarea', 'select', 'checkbox'];

function buildCriteria(input: Record<string, any>) {
  const base = input.scoring_criteria && typeof input.scoring_criteria === 'object' ? input.scoring_criteria : {};
  const explanation =
    input.explanation !== undefined
      ? String(input.explanation || '').trim()
      : input.description !== undefined
        ? String(input.description || '').trim()
        : base.explanation
          ? String(base.explanation)
          : '';
  const position =
    input.position !== undefined ? String(input.position || '').trim() : base.position ? String(base.position) : '';
  return {
    ...base,
    ...(explanation ? { explanation } : {}),
    ...(position ? { position } : {}),
  };
}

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

      if (user.role !== 'platform_owner') {
        return json(res, 403, { error: 'Only platform owners can configure screening criteria' });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        if (!body.section_id) return json(res, 400, { error: 'section_id required' });
        const [section] = await db.select().from(screeningSections).where(eq(screeningSections.id, body.section_id));
        if (!section) return json(res, 404, { error: 'Section not found' });
        const name = String(body.name ?? '').trim();
        if (!name) return json(res, 400, { error: 'Criterion name is required' });
        const type = FIELD_TYPES.includes(body.type) ? body.type : 'score';
        const maxScore =
          body.max_score === null || body.max_score === undefined || body.max_score === ''
            ? null
            : Number(body.max_score);
        if (maxScore !== null && (!Number.isFinite(maxScore) || maxScore <= 0)) {
          return json(res, 400, { error: 'Max score must be greater than zero' });
        }
        const [field] = await db.insert(screeningFields).values({
          section_id: body.section_id,
          name,
          type,
          required: body.required === true,
          options: Array.isArray(body.options) ? body.options.map(String) : [],
          scoring_criteria: buildCriteria(body),
          max_score: maxScore !== null ? String(maxScore) : null,
          order: Number(body.order ?? 0),
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_field_created', affectedRecord: 'screening_fields', affectedRecordId: field.id });
        return json(res, 201, { field });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const payload: Record<string, any> = {};
        if (body.name !== undefined) payload.name = String(body.name).trim();
        if (body.type !== undefined) payload.type = FIELD_TYPES.includes(body.type) ? body.type : 'score';
        if (body.required !== undefined) payload.required = body.required === true;
        if (body.options !== undefined) payload.options = Array.isArray(body.options) ? body.options.map(String) : [];
        if (body.order !== undefined) payload.order = Number(body.order);
        if ('max_score' in body) {
          const maxScore =
            body.max_score === null || body.max_score === undefined || body.max_score === ''
              ? null
              : Number(body.max_score);
          if (maxScore !== null && (!Number.isFinite(maxScore) || maxScore <= 0)) {
            return json(res, 400, { error: 'Max score must be greater than zero' });
          }
          payload.max_score = maxScore !== null ? String(maxScore) : null;
        }
        if ('scoring_criteria' in body || 'explanation' in body || 'description' in body || 'position' in body) {
          const [current] = await db.select().from(screeningFields).where(eq(screeningFields.id, id));
          if (!current) return json(res, 404, { error: 'Field not found' });
          payload.scoring_criteria = buildCriteria({
            ...body,
            scoring_criteria: { ...(current.scoring_criteria || {}), ...(body.scoring_criteria || {}) },
          });
        }
        const [field] = await db.update(screeningFields).set(payload).where(eq(screeningFields.id, id)).returning();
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
