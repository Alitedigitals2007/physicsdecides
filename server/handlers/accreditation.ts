import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import {
  accreditationCredentials,
  anonymousVotingCredentials,
  voters,
  elections,
  spentCredentials,
} from '../../db/schema';
import { auditLog } from '../../lib/audit';
import {
  buildVotingLink,
  ensureAccreditationCredential,
  ensureVotingCredential,
  getVoterCredentialHistory,
  markVoterAccredited,
  trySendAccreditationEmail,
  trySendVotingLinkEmail,
} from '../lib/accreditation';
import { eq, desc, and, inArray, ne } from 'drizzle-orm';
import { syncElectionLifecycle } from '../../lib/lifecycle';
import { getVotingWindowState } from '../../lib/election-window';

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
      const [voter] = await db.select().from(voters).where(eq(voters.id, cred.voter_id));
      const [election] = await db
        .select()
        .from(elections)
        .where(eq(elections.id, cred.election_id));
      // Re-opening or refreshing a completed accreditation link should show
      // the completion state rather than an error.
      if (cred.status === 'used') {
        return json(res, 200, {
          valid: false,
          completed: true,
          voter,
          election,
          credentialId: cred.id,
        });
      }
      if (cred.status !== 'pending') {
        return json(res, 400, { error: 'Credential already used or expired' });
      }
      if (new Date(cred.expires_at) < new Date()) {
        return json(res, 400, { error: 'Credential expired' });
      }
      const history = await getVoterCredentialHistory(cred.voter_id, cred.election_id);
      if (history.some((c) => c.status === 'used')) {
        return json(res, 200, {
          valid: false,
          completed: true,
          voter,
          election,
          credentialId: cred.id,
        });
      }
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
        if (cred.status === 'used') {
          return json(res, 200, {
            ok: true,
            accredited: true,
            completed: true,
            electionId: cred.election_id,
          });
        }
        if (cred.status !== 'pending') {
          return json(res, 400, { error: 'Credential is no longer valid' });
        }
        if (new Date(cred.expires_at) < new Date()) {
          return json(res, 400, { error: 'Credential expired' });
        }
        const history = await getVoterCredentialHistory(cred.voter_id, cred.election_id);
        if (history.some((c) => c.status === 'used' && c.id !== credentialId)) {
          return json(res, 400, { error: 'This voter has already accredited for this election' });
        }
        await db
          .update(accreditationCredentials)
          .set({ status: 'used', used_at: new Date() })
          .where(eq(accreditationCredentials.id, credentialId));
        await db
          .update(accreditationCredentials)
          .set({ status: 'revoked' })
          .where(
            and(
              eq(accreditationCredentials.voter_id, cred.voter_id),
              eq(accreditationCredentials.election_id, cred.election_id),
              eq(accreditationCredentials.status, 'pending'),
              ne(accreditationCredentials.id, credentialId)
            )
          );
        await db.insert(spentCredentials).values({ credential_id: credentialId });
        await markVoterAccredited(cred.voter_id);
        await auditLog({
          action: 'voter_accredited',
          affectedRecord: 'accreditation_credentials',
          affectedRecordId: credentialId,
          metadata: { election_id: cred.election_id },
        });
        // Accreditation is complete. The voting link is NOT generated or sent
        // here: it is sent separately to accredited voters on election day so
        // the two links remain independent.
        return json(res, 200, {
          ok: true,
          accredited: true,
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

        if (body.action === 'issue' || body.action === 'resend') {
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
          const result = await ensureAccreditationCredential(voter.id, electionId, {
            forceNew: body.force_new === true,
          });
          if (result.alreadyUsed || !result.link) {
            return json(res, 409, {
              error: 'This voter has already completed accreditation.',
              credential: result.credential,
            });
          }
          if (body.auto_accredit === true) await markVoterAccredited(voter.id);
          const shouldSend = body.send_email !== false;
          const emailSent = shouldSend
            ? await trySendAccreditationEmail(voter.email, election.name, result.link)
            : false;
          await auditLog({
            actorId: user.id,
            action: body.action === 'resend' ? 'accreditation_resent' : 'accreditation_issued',
            affectedRecord: 'accreditation_credentials',
            affectedRecordId: result.credential.id,
            metadata: {
              election_id: electionId,
              voter_id: voter.id,
              reused: result.reused,
              email_sent: emailSent,
            },
          });
          return json(res, body.action === 'resend' ? 200 : 201, {
            credential: result.credential,
            link: result.link,
            emailSent,
            reused: result.reused,
          });
        }

        if (body.action === 'issue_bulk') {
          const electionId = body.election_id;
          if (!electionId) return json(res, 400, { error: 'election_id required' });
          const [election] = await db
            .select()
            .from(elections)
            .where(eq(elections.id, electionId));
          if (!election) return json(res, 404, { error: 'Election not found' });
          const ids: string[] = Array.isArray(body.ids)
            ? body.ids.filter((x: unknown) => typeof x === 'string')
            : [];
          const accreditedOnly = body.accredited_only === true;

          const filters = [eq(voters.election_id, electionId)];
          if (ids.length) filters.push(inArray(voters.id, ids));
          if (accreditedOnly) filters.push(eq(voters.is_accredited, true));
          const targetVoters = await db
            .select()
            .from(voters)
            .where(and(...filters));

          const issued: Array<{
            voterId: string;
            full_name: string;
            email: string;
            link: string;
            reused: boolean;
            emailSent: boolean;
          }> = [];
          const alreadyUsed: string[] = [];
          const shouldSend = body.send_email !== false;
          const autoAccredit = body.auto_accredit === true;

          for (const voter of targetVoters) {
            const result = await ensureAccreditationCredential(voter.id, electionId);
            if (result.alreadyUsed || !result.link) {
              alreadyUsed.push(voter.id);
              continue;
            }
            if (autoAccredit) await markVoterAccredited(voter.id);
            // Don't re-send the email when the voter already has a pending
            // (reused) accreditation link — that would duplicate the invite.
            const emailSent =
              shouldSend && !result.reused
                ? await trySendAccreditationEmail(voter.email, election.name, result.link)
                : false;
            issued.push({
              voterId: voter.id,
              full_name: voter.full_name,
              email: voter.email,
              link: result.link,
              reused: result.reused,
              emailSent,
            });
          }

          await auditLog({
            actorId: user.id,
            action: 'accreditation_bulk_issued',
            affectedRecord: 'elections',
            affectedRecordId: electionId,
            metadata: {
              count: issued.length,
              already_used: alreadyUsed.length,
              emails_sent: issued.filter((i) => i.emailSent).length,
            },
          });
          return json(res, 201, {
            issuedCount: issued.length,
            issued,
            alreadyUsedCount: alreadyUsed.length,
            emailsSent: issued.filter((i) => i.emailSent).length,
          });
        }

        if (body.action === 'send_vote_links') {
          const electionId = body.election_id;
          if (!electionId) return json(res, 400, { error: 'election_id required' });
          await syncElectionLifecycle();
          const [election] = await db
            .select()
            .from(elections)
            .where(eq(elections.id, electionId));
          if (!election) return json(res, 404, { error: 'Election not found' });

          const windowState = getVotingWindowState(election);
          if (election.status !== 'voting' || windowState === 'upcoming' || windowState === 'ended') {
            const message =
              windowState === 'upcoming'
                ? 'Voting has not opened yet. Send voting links once the voting window opens.'
                : windowState === 'ended'
                  ? 'The voting window has ended. Voting links can no longer be sent.'
                  : 'Voting is not open for this election. Set the election status to voting before sending voting links.';
            return json(res, 400, { error: message });
          }

          const ids: string[] = Array.isArray(body.ids)
            ? body.ids.filter((x: unknown) => typeof x === 'string')
            : [];
          // Voting links are only ever sent to voters who are accredited.
          const filters = [
            eq(voters.election_id, electionId),
            eq(voters.is_accredited, true),
          ];
          if (ids.length) filters.push(inArray(voters.id, ids));
          const targetVoters = await db
            .select()
            .from(voters)
            .where(and(...filters));
          if (!targetVoters.length) {
            return json(res, 400, { error: 'No accredited voters found for this election' });
          }

          const issued: Array<{
            voterId: string;
            full_name: string;
            email: string;
            link: string;
            reused: boolean;
            emailSent: boolean;
          }> = [];
          const alreadyVoted: Array<{ voterId: string; full_name: string; email: string }> = [];
          const shouldSend = body.send_email !== false;
          const validHashes = new Set<string>();
          const pending: Array<{
            voter: (typeof targetVoters)[number];
            link: string;
            reused: boolean;
          }> = [];

          for (const voter of targetVoters) {
            const result = await ensureVotingCredential(voter.id, electionId);
            validHashes.add(result.credential.credential_hash);
            if (result.alreadyUsed) {
              alreadyVoted.push({ voterId: voter.id, full_name: voter.full_name, email: voter.email });
              continue;
            }
            pending.push({
              voter,
              link: buildVotingLink(electionId, result.token),
              reused: !result.created,
            });
          }

          // When sending to everyone, remove any stale unused credentials that
          // do not correspond to a current accredited voter. This cleans up
          // credentials issued by the old flow (random token created during
          // accreditation) so a voter cannot hold two valid voting links.
          if (!ids.length) {
            const unused = await db
              .select({
                id: anonymousVotingCredentials.id,
                credential_hash: anonymousVotingCredentials.credential_hash,
              })
              .from(anonymousVotingCredentials)
              .where(
                and(
                  eq(anonymousVotingCredentials.election_id, electionId),
                  eq(anonymousVotingCredentials.is_used, false)
                )
              );
            const staleIds = unused
              .filter((row) => !validHashes.has(row.credential_hash))
              .map((row) => row.id);
            if (staleIds.length) {
              await db
                .delete(anonymousVotingCredentials)
                .where(inArray(anonymousVotingCredentials.id, staleIds));
            }
          }

          for (const item of pending) {
            const emailSent = shouldSend
              ? await trySendVotingLinkEmail(item.voter.email, election.name, item.link)
              : false;
            issued.push({
              voterId: item.voter.id,
              full_name: item.voter.full_name,
              email: item.voter.email,
              link: item.link,
              reused: item.reused,
              emailSent,
            });
          }

          await auditLog({
            actorId: user.id,
            action: 'vote_links_sent',
            affectedRecord: 'elections',
            affectedRecordId: electionId,
            metadata: {
              count: issued.length,
              already_voted: alreadyVoted.length,
              emails_sent: issued.filter((i) => i.emailSent).length,
            },
          });
          return json(res, 201, {
            issuedCount: issued.length,
            issued,
            emailsSent: issued.filter((i) => i.emailSent).length,
            alreadyVotedCount: alreadyVoted.length,
            alreadyVoted,
          });
        }

        return json(res, 400, { error: 'Unknown action' });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
