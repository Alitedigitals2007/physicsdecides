import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, requireMethod, getBody } from '../lib/response';
import { screeningExercises, screeningApplicants, screeningAssessments, screeningOfficers } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, desc } from 'drizzle-orm';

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

      if (req.method === 'POST') {
        const body = await getBody(req);
        const [exercise] = await db.insert(screeningExercises).values({
          ...body,
          created_by: user.id,
        }).returning();
        await auditLog({ actorId: user.id, action: 'screening_exercise_created', affectedRecord: 'screening_exercises', affectedRecordId: exercise.id });
        return json(res, 201, { exercise });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody(req);
        const [exercise] = await db.update(screeningExercises)
          .set({ ...body, updated_at: new Date() })
          .where(eq(screeningExercises.id, id))
          .returning();
        await auditLog({ actorId: user.id, action: 'screening_exercise_updated', affectedRecord: 'screening_exercises', affectedRecordId: id, metadata: { fields: Object.keys(body) } });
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
