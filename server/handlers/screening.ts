import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { screeningExercises } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, desc } from 'drizzle-orm';

const EXERCISE_FIELDS = [
  'election_id',
  'title',
  'description',
  'instructions',
  'starts_at',
  'ends_at',
  'state',
  'scoring_config',
  'pass_mark',
] as const;

function pickExerciseFields(input: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const key of EXERCISE_FIELDS) {
    if (key in input && input[key] !== undefined) out[key] = input[key];
  }
  if ('starts_at' in out) out.starts_at = out.starts_at ? new Date(out.starts_at) : null;
  if ('ends_at' in out) out.ends_at = out.ends_at ? new Date(out.ends_at) : null;
  if ('pass_mark' in out) out.pass_mark = String(out.pass_mark ?? 0);
  if ('election_id' in out) out.election_id = out.election_id || null;
  return out;
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'screening_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [exercise] = await db.select().from(screeningExercises).where(eq(screeningExercises.id, id));
          if (!exercise) return json(res, 404, { error: 'Screening exercise not found' });
          return json(res, 200, { exercise });
        }
        const list = await db.select().from(screeningExercises).orderBy(desc(screeningExercises.created_at));
        return json(res, 200, { exercises: list });
      }

      if (user.role !== 'platform_owner') {
        return json(res, 403, { error: 'Only platform owners can configure screening exercises' });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        const title = String(body.title ?? '').trim();
        if (!title) return json(res, 400, { error: 'Title is required' });
        const payload = pickExerciseFields(body);
        payload.title = title;
        const [exercise] = await db.insert(screeningExercises).values({
          ...payload,
          created_by: user.id,
        } as any).returning();
        await auditLog({ actorId: user.id, action: 'screening_exercise_created', affectedRecord: 'screening_exercises', affectedRecordId: exercise.id });
        return json(res, 201, { exercise });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const payload = pickExerciseFields(body);
        if (payload.title !== undefined) payload.title = String(payload.title).trim();
        const [exercise] = await db.update(screeningExercises)
          .set({ ...payload, updated_at: new Date() })
          .where(eq(screeningExercises.id, id))
          .returning();
        await auditLog({ actorId: user.id, action: 'screening_exercise_updated', affectedRecord: 'screening_exercises', affectedRecordId: id, metadata: { fields: Object.keys(payload) } });
        return json(res, 200, { exercise });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(screeningExercises).where(eq(screeningExercises.id, id));
        await auditLog({ actorId: user.id, action: 'screening_exercise_deleted', affectedRecord: 'screening_exercises', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
