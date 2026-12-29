import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { candidates, elections, positions } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, desc } from 'drizzle-orm';

const CANDIDATE_FIELDS = [
  'election_id',
  'position_id',
  'full_name',
  'email',
  'departmental_identifier',
  'biography',
  'manifesto',
  'photo_url',
  'document_urls',
  'nomination_details',
  'screening_status',
  'is_approved',
  'is_withdrawn',
  'is_disqualified',
  'display_order',
] as const;

function pickCandidateFields(input: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const key of CANDIDATE_FIELDS) {
    if (key in input && input[key] !== undefined) out[key] = input[key];
  }
  return out;
}

function validatePhotoUrl(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  const url = String(value);
  if (url.length > 2_500_000) {
    throw new Error('Photo is too large. Please choose a smaller image.');
  }
  if (!/^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(url)) {
    throw new Error('Photo must be an image URL or uploaded image');
  }
  return url;
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [candidate] = await db.select().from(candidates).where(eq(candidates.id, id));
          if (!candidate) return json(res, 404, { error: 'Candidate not found' });
          return json(res, 200, { candidate });
        }
        const positionId = url.searchParams.get('position_id');
        const electionId = url.searchParams.get('election_id');
        let query: any = db.select().from(candidates);
        if (positionId) query = db.select().from(candidates).where(eq(candidates.position_id, positionId));
        else if (electionId) query = db.select().from(candidates).where(eq(candidates.election_id, electionId));
        const list = await query.orderBy(desc(candidates.created_at));
        return json(res, 200, { candidates: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);
        const electionId = body.election_id;
        if (!electionId) return json(res, 400, { error: 'Select an election first' });
        const [election] = await db.select().from(elections).where(eq(elections.id, electionId));
        if (!election) return json(res, 404, { error: 'Election not found' });
        const positionId = body.position_id;
        if (!positionId) return json(res, 400, { error: 'Select a position for this candidate' });
        const [position] = await db.select().from(positions).where(eq(positions.id, positionId));
        if (!position || position.election_id !== electionId) {
          return json(res, 400, { error: 'Position does not belong to this election' });
        }
        const full_name = String(body.full_name ?? '').trim();
        if (!full_name) return json(res, 400, { error: 'Candidate name is required' });
        const payload = pickCandidateFields(body);
        payload.election_id = electionId;
        payload.position_id = positionId;
        payload.full_name = full_name;
        if (typeof payload.email === 'string') payload.email = payload.email.trim().toLowerCase() || null;
        payload.photo_url = validatePhotoUrl(body.photo_url);
        payload.is_approved = body.is_approved !== false;
        if (!payload.display_order) {
          const existing = await db.select({ id: candidates.id }).from(candidates).where(eq(candidates.position_id, positionId));
          payload.display_order = existing.length;
        }
        const [candidate] = await db.insert(candidates).values(payload as any).returning();
        await auditLog({ actorId: user.id, action: 'candidate_created', affectedRecord: 'candidates', affectedRecordId: candidate.id, metadata: { name: candidate.full_name, election_id: candidate.election_id } });
        return json(res, 201, { candidate });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const payload = pickCandidateFields(body);
        if (payload.full_name !== undefined) payload.full_name = String(payload.full_name).trim();
        if ('photo_url' in body) payload.photo_url = validatePhotoUrl(body.photo_url);
        if (payload.position_id) {
          const [existing] = await db.select().from(candidates).where(eq(candidates.id, id));
          if (!existing) return json(res, 404, { error: 'Candidate not found' });
          const [position] = await db.select().from(positions).where(eq(positions.id, payload.position_id));
          if (!position || position.election_id !== existing.election_id) {
            return json(res, 400, { error: 'Position does not belong to this election' });
          }
        }
        const [candidate] = await db.update(candidates).set({ ...payload, updated_at: new Date() }).where(eq(candidates.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'candidate_updated', affectedRecord: 'candidates', affectedRecordId: id, metadata: { fields: Object.keys(payload) } });
        return json(res, 200, { candidate });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(candidates).where(eq(candidates.id, id));
        await auditLog({ actorId: user.id, action: 'candidate_deleted', affectedRecord: 'candidates', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
