import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import {
  accreditationCredentials,
  voters,
  elections,
  spentCredentials,
  anonymousVotingCredentials,
} from '../../db/schema';
import { sendAccreditationEmail } from '../../lib/email';
import { generateSecureToken, hashToken, expiresInMinutes } from '../../lib/tokens';
import { auditLog } from '../../lib/audit';
import { eq, desc, and, isNull } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    const url = new URL(req.url!, `http://${req.headers.host}`);

    // ----- Public endpoints (voter-facing, no dashboard account) -----
    if (req.method === 'GET' && url.searchParams.get('token')) {
      const token = url.searchParams.get('token')!;
      const [cred] = await db
        .select()
        .from(accreditationCredentials)
        .where(eq(accreditationCredentials.token, token));
      if (!cred) return json(res, 404, { error: 'Invalid credential' });
      if (cred.status !== 'pending') {
        return json(res, 400, { error: 'Credential already used or expired' });
      }
      if (new Date(cred.expires_at) < new Date()) {
        return json(res, 400, { error: 'Credential expired' });
      }
      const [voter] = await db.select().from(voters).where(eq(voters.id, cred.voter_id));
      const [election] = await db
        .select()
        .from(elections)
        .where(eq(elections.id, cred.election_id));
      return json(res, 200, { valid: true, voter, election, credentialId: cred.id });
    }

    if (req.method === 'POST') {
      const body = await getBody<Record<string, any>>(req);
      if (body.action === 'use') {
        const { credentialId } = body as { credentialId: string };
        const [cred] = await db
          .select()
          .from(accreditationCredentials)
          .where(eq(accreditationCredentials.id, credentialId));
        if (!cred) return json(res, 404, { error: 'Credential not found' });
        if (cred.status !== 'pending') {
          return json(res, 400, { error: 'Credential already used' });
        }
        if (new Date(cred.expires_at) < new Date()) {
          return json(res, 400, { error: 'Credential expired' });
        }
        await db
          .update(accreditationCredentials)
          .set({ status: 'used', used_at: new Date() })
          .where(eq(accreditationCredentials.id, credentialId));
        await db.insert(spentCredentials).values({ credential_id: credentialId });
        await db
          .update(voters)
          .set({ is_accredited: true })
          .where(eq(voters.id, cred.voter_id));

        // Issue an anonymous voting credential. The raw token is returned once
        // and only its hash is stored, so the ballot box cannot join it back
        // to the voter eligibility record.
        const anonToken = generateSecureToken();
        await db.insert(anonymousVotingCredentials).values({
          election_id: cred.election_id,
          credential_hash: hashToken(anonToken),
          is_used: false,
        });
        await auditLog({
          action: 'voter_accredited',
          affectedRecord: 'accreditation_credentials',
          affectedRecordId: credentialId,
          metadata: { election_id: cred.election_id },
        });
        return json(res, 200, {
          ok: true,
          anonymousCredential: anonToken,
          electionId: cred.election_id,
        });
      }
    }

    // ----- Authenticated admin endpoints -----
    await withAuth(req, res, ['platform_owner', 'election_officer'], async (user) => {
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [cred] = await db
            .select()
            .from(accreditationCredentials)
            .where(eq(accreditationCredentials.id, id));
          if (!cred) return json(res, 404, { error: 'Credential not found' });
          return json(res, 200, { credential: cred });
        }
        const electionId = url.searchParams.get('election_id');
        const query = electionId
          ? db
              .select()
              .from(accreditationCredentials)
              .where(eq(accreditationCredentials.election_id, electionId))
          : db.select().from(accreditationCredentials);
        const list = await query.orderBy(desc(accreditationCredentials.created_at));
        return json(res, 200, { credentials: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<Record<string, any>>(req);

        if (body.action === 'revoke') {
          const [cred] = await db
            .update(accreditationCredentials)
            .set({ status: 'revoked' })
            .where(eq(accreditationCredentials.id, body.id))
            .returning();
          await auditLog({
            actorId: user.id,
            action: 'accreditation_revoked',
            affectedRecord: 'accreditation_credentials',
            affectedRecordId: body.id,
          });
          return json(res, 200, { credential: cred });
        }

        if (body.action === 'issue') {
          const [voter] = await db
            .select()
            .from(voters)
            .where(eq(voters.id, body.voter_id));
          if (!voter) return json(res, 404, { error: 'Voter not found' });
          const electionId = body.election_id || voter.election_id;
          const [election] = await db
            .select()
            .from(elections)
            .where(eq(elections.id, electionId));
          if (!election) return json(res, 404, { error: 'Election not found' });
          const token = generateSecureToken();
          const [cred] = await db
            .insert(accreditationCredentials)
            .values({
              voter_id: voter.id,
              election_id: electionId,
              token,
              expires_at: expiresInMinutes(60 * 48),
            })
            .returning();
          const link = `${process.env.APP_URL || 'http://localhost:5173'}/accreditation?token=${token}`;
          let emailSent = true;
          try {
            await sendAccreditationEmail(voter.email, election.name, link);
          } catch (err) {
            emailSent = false;
            console.error('Accreditation email failed', err);
          }
          await auditLog({
            actorId: user.id,
            action: 'accreditation_issued',
            affectedRecord: 'accreditation_credentials',
            affectedRecordId: cred.id,
            metadata: { election_id: electionId, voter_id: voter.id },
          });
          return json(res, 201, { credential: cred, link, emailSent });
        }

        if (body.action === 'issue_bulk') {
          const electionId = body.election_id;
          if (!electionId) return json(res, 400, { error: 'election_id required' });
          const [election] = await db
            .select()
            .from(elections)
            .where(eq(elections.id, electionId));
          if (!election) return json(res, 404, { error: 'Election not found' });
          const votersList = await db
            .select()
            .from(voters)
            .where(and(eq(voters.election_id, electionId), eq(voters.is_accredited, false)));
          const issued: Array<{ voterId: string; link: string }> = [];
          for (const voter of votersList) {
            const token = generateSecureToken();
            await db.insert(accreditationCredentials).values({
              voter_id: voter.id,
              election_id: electionId,
              token,
              expires_at: expiresInMinutes(60 * 48),
            });
            const link = `${process.env.APP_URL || 'http://localhost:5173'}/accreditation?token=${token}`;
            await sendAccreditationEmail(voter.email, election.name, link).catch((err) =>
              console.error('Accreditation email failed for', voter.email, err)
            );
            issued.push({ voterId: voter.id, link });
          }
          await auditLog({
            actorId: user.id,
            action: 'accreditation_bulk_issued',
            affectedRecord: 'elections',
            affectedRecordId: electionId,
            metadata: { count: issued.length },
          });
          return json(res, 201, { issuedCount: issued.length, issued });
        }

        return json(res, 400, { error: 'Unknown action' });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
