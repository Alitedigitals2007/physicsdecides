import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { accreditationCredentials, elections, voters } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { ensureAccreditationCredential, markVoterAccredited, trySendAccreditationEmail } from '../lib/accreditation';
import { eq, desc, inArray, and } from 'drizzle-orm';

const VOTER_FIELDS = [
  'election_id',
  'full_name',
  'email',
  'departmental_identifier',
  'level',
  'class_group',
  'eligibility_status',
  'is_accredited',
] as const;

function pickVoterFields(input: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const key of VOTER_FIELDS) {
    if (key in input && input[key] !== undefined) out[key] = input[key];
  }
  return out;
}

async function attachCredentials<T extends { id: string; election_id: string }>(rows: T[]) {
  if (!rows.length) return rows.map((v) => ({ ...v, credential: null }));
  const electionIds = Array.from(new Set(rows.map((r) => r.election_id)));
  const voterIds = rows.map((r) => r.id);
  const credentials = await db
    .select()
    .from(accreditationCredentials)
    .where(
      and(
        inArray(accreditationCredentials.voter_id, voterIds),
        inArray(accreditationCredentials.election_id, electionIds)
      )
    )
    .orderBy(desc(accreditationCredentials.created_at));
  const latest = new Map<string, (typeof credentials)[number]>();
  for (const cred of credentials) {
    if (!latest.has(cred.voter_id)) latest.set(cred.voter_id, cred);
  }
  return rows.map((v) => ({ ...v, credential: latest.get(v.id) ?? null }));
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [voter] = await db.select().from(voters).where(eq(voters.id, id));
          if (!voter) return json(res, 404, { error: 'Voter not found' });
          const [withCred] = await attachCredentials([voter]);
          return json(res, 200, { voter: withCred });
        }
        const electionId = url.searchParams.get('election_id');
        const query = electionId
          ? db.select().from(voters).where(eq(voters.election_id, electionId))
          : db.select().from(voters);
        const list = await query.orderBy(desc(voters.created_at));
        return json(res, 200, { voters: await attachCredentials(list) });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);

        if (body.action === 'bulk_create') {
          const electionId = body.election_id;
          if (!electionId) return json(res, 400, { error: 'Select an election first' });
          const [election] = await db.select().from(elections).where(eq(elections.id, electionId));
          if (!election) return json(res, 404, { error: 'Election not found' });
          const rawRows = Array.isArray(body.voters) ? body.voters : [];
          if (!rawRows.length) return json(res, 400, { error: 'Add at least one voter' });

          const autoAccredit = body.auto_accredit !== false;
          const sendLinks = body.send_links === true;
          const existing = await db
            .select({ email: voters.email, departmental_identifier: voters.departmental_identifier })
            .from(voters)
            .where(eq(voters.election_id, electionId));
          const seenEmails = new Set(existing.map((v) => v.email.trim().toLowerCase()));
          const seenIds = new Set(existing.map((v) => v.departmental_identifier.trim().toLowerCase()));
          const skipped: Array<{ row: number; reason: string }> = [];
          const values: Array<{
            election_id: string;
            full_name: string;
            email: string;
            departmental_identifier: string;
            level: string | null;
            class_group: string | null;
            is_accredited: boolean;
          }> = [];

          rawRows.forEach((raw: any, index: number) => {
            const full_name = String(raw?.full_name ?? '').trim();
            const email = String(raw?.email ?? '').trim().toLowerCase();
            if (!full_name) {
              skipped.push({ row: index + 1, reason: 'Missing full name' });
              return;
            }
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              skipped.push({ row: index + 1, reason: 'Invalid email address' });
              return;
            }
            const derivedIdentifier = email.split('@')[0] || `voter-${index + 1}`;
            const departmental_identifier = String(raw?.departmental_identifier ?? '').trim() || derivedIdentifier;
            const emailKey = email.toLowerCase();
            const idKey = departmental_identifier.toLowerCase();
            if (seenEmails.has(emailKey)) {
              skipped.push({ row: index + 1, reason: 'Duplicate email' });
              return;
            }
            if (seenIds.has(idKey)) {
              skipped.push({ row: index + 1, reason: 'Duplicate identifier' });
              return;
            }
            seenEmails.add(emailKey);
            seenIds.add(idKey);
            values.push({
              election_id: electionId,
              full_name,
              email,
              departmental_identifier,
              level: raw?.level ? String(raw.level).trim() : null,
              class_group: raw?.class_group ? String(raw.class_group).trim() : null,
              is_accredited: autoAccredit,
            });
          });

          if (!values.length) {
            return json(res, 400, {
              error: 'No valid new voters found',
              skipped,
              createdCount: 0,
            });
          }

          const created = await db.insert(voters).values(values).returning();
          const links: Array<{
            voterId: string;
            full_name: string;
            email: string;
            link: string | null;
            emailSent: boolean;
            reused: boolean;
          }> = [];

          if (sendLinks) {
            for (const voter of created) {
              if (autoAccredit) await markVoterAccredited(voter.id);
              const result = await ensureAccreditationCredential(voter.id, electionId);
              if (result.link) {
                // Only email the accreditation link when it's a new credential,
                // not when the voter already has a pending one.
                const emailSent =
                  result.link && !result.reused
                    ? await trySendAccreditationEmail(voter.email, election.name, result.link)
                    : false;
                links.push({
                  voterId: voter.id,
                  full_name: voter.full_name,
                  email: voter.email,
                  link: result.link,
                  emailSent,
                  reused: result.reused,
                });
              }
            }
          }

          await auditLog({
            actorId: user.id,
            action: 'voters_bulk_created',
            affectedRecord: 'elections',
            affectedRecordId: electionId,
            metadata: {
              created: created.length,
              skipped: skipped.length,
              auto_accredit: autoAccredit,
              send_links: sendLinks,
            },
          });
          return json(res, 201, {
            voters: created,
            createdCount: created.length,
            skipped,
            skippedCount: skipped.length,
            links,
          });
        }

        if (body.action === 'bulk_delete') {
          const ids = Array.isArray(body.ids) ? body.ids.filter((x: unknown) => typeof x === 'string') : [];
          if (!ids.length) return json(res, 400, { error: 'Select at least one voter to delete' });
          const deleted = body.election_id
            ? await db
                .delete(voters)
                .where(and(inArray(voters.id, ids), eq(voters.election_id, body.election_id)))
                .returning({ id: voters.id })
            : await db.delete(voters).where(inArray(voters.id, ids)).returning({ id: voters.id });
          await auditLog({
            actorId: user.id,
            action: 'voters_bulk_deleted',
            affectedRecord: 'voters',
            metadata: { count: deleted.length, ids: deleted.map((d) => d.id) },
          });
          return json(res, 200, { ok: true, deletedCount: deleted.length });
        }

        const electionId = body.election_id;
        if (!electionId) return json(res, 400, { error: 'Select an election first' });
        const [election] = await db.select().from(elections).where(eq(elections.id, electionId));
        if (!election) return json(res, 404, { error: 'Election not found' });
        const full_name = String(body.full_name ?? '').trim();
        const email = String(body.email ?? '').trim().toLowerCase();
        if (!full_name) return json(res, 400, { error: 'Full name is required' });
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json(res, 400, { error: 'A valid email address is required' });
        }
        const payload = pickVoterFields(body);
        payload.full_name = full_name;
        payload.email = email;
        payload.departmental_identifier =
          String(body.departmental_identifier ?? '').trim() || email.split('@')[0];
        payload.election_id = electionId;
        payload.is_accredited = body.is_accredited !== false;
        const [voter] = await db.insert(voters).values(payload as any).returning();
        await auditLog({ actorId: user.id, action: 'voter_created', affectedRecord: 'voters', affectedRecordId: voter.id, metadata: { election_id: voter.election_id } });
        return json(res, 201, { voter });
      }

      if (req.method === 'PATCH' && id) {
        const body = await getBody<Record<string, any>>(req);
        const payload = pickVoterFields(body);
        if (typeof payload.email === 'string') payload.email = payload.email.trim().toLowerCase();
        const [voter] = await db.update(voters).set({ ...payload, updated_at: new Date() }).where(eq(voters.id, id)).returning();
        await auditLog({ actorId: user.id, action: 'voter_updated', affectedRecord: 'voters', affectedRecordId: id, metadata: { fields: Object.keys(payload) } });
        return json(res, 200, { voter });
      }

      if (req.method === 'DELETE' && id) {
        await db.delete(voters).where(eq(voters.id, id));
        await auditLog({ actorId: user.id, action: 'voter_deleted', affectedRecord: 'voters', affectedRecordId: id });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
