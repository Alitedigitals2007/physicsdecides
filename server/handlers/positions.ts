import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { elections, positions } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, asc, desc } from 'drizzle-orm';

const POSITION_FIELDS = [
  'election_id',
  'name',
  'description',
  'seats',
  'voting_method',
  'max_selections',
  'allow_abstention',
  'display_order',
] as const;

function pickPositionFields(input: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const key of POSITION_FIELDS) {
    if (key in input && input[key] !== undefined) out[key] = input[key];
  }
  return out;
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [position] = await db.select().from(positions).where(eq(positions.id, id));
          if (!position) return json(res, 404, { error: 'Position not found' });
          return json(res, 200, { position });
        }
        const electionId = url.searchParams.get('election_id');
        const query = electionId
          ? db.select().from(positions).where(eq(positions.election_id, electionId))
          : db.select().from(positions);
        const list = await query.orderBy(asc(positions.display_order), desc(positions.created_at));
        return json(res, 200, { positions: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        const electionId = body.election_id;
        if (!electionId) return json(res, 400, { error: 'Select an election first' });
        const [election] = await db.select().from(elections).where(eq(elections.id, electionId));
        if (!election) return json(res, 404, { error: 'Election not found' });
        const name = String(body.name ?? '').trim();
        if (!name) return json(res, 400, { error: 'Position name is required' });
        const seats = Math.max(1, Number(body.seats || 1));
        const existing = await db.select({ id: positions.id }).from(positions).where(eq(positions.election_id, electionId));
        const payload = pickPositionFields(body);
        payload.name = name;
        payload.seats = seats;
        payload.max_selections = body.max_selections ? Number(body.max_selections) : seats;
        payload.voting_method = payload.voting_method || election.voting_method;
        payload.display_order = body.display_order ?? existing.length;
        const [position] = await db.insert(positions).values(payload as any).returning();
        await auditLog({ actorId: user.id, action: 'position_created', affectedRecord: 'positions', affectedRecordId: position.id, metadata: { name: position.name, election_id: position.election_id } });
        return json(res, 201, { position });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const payload = pickPositionFields(body);
        if (payload.name !== undefined) payload.name = String(payload.name).trim();
        if (payload.seats !== undefined) payload.seats = Math.max(1, Number(payload.seats));
        const [position] = await db.update(positions).set({ ...payload, updated_at: new Date() }).where(eq(positions.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'position_updated', affectedRecord: 'positions', affectedRecordId: id, metadata: { fields: Object.keys(payload) } });
        return json(res, 200, { position });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(positions).where(eq(positions.id, id));
        await auditLog({ actorId: user.id, action: 'position_deleted', affectedRecord: 'positions', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
