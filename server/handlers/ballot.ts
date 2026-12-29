import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { json, handleError, getBody } from '../lib/response';
import {
  elections,
  anonymousVotingCredentials,
  encryptedBallots,
  ballotVerificationRecords,
  positions,
  candidates,
} from '../../db/schema';
import { encryptBallot, encryptBallotForPublicKey } from '../../lib/ballot';
import { hashToken } from '../../lib/tokens';
import { auditLog } from '../../lib/audit';
import { getVotingWindowState, votingWindowMessage } from '../../lib/election-window';
import { eq, and, asc } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { syncElectionLifecycle } from '../../lib/lifecycle';

interface Selection {
  position_id: string;
  candidate_ids: string[];
  abstain?: boolean;
}

function votingError(election: {
  status: string;
  starts_at: Date | null;
  ends_at: Date | null;
}): string | null {
  if (election.status !== 'voting') return 'Voting is not open';
  const state = getVotingWindowState(election);
  if (state === 'upcoming' || state === 'ended') {
    return votingWindowMessage(state, election.starts_at, election.ends_at) || 'Voting is not open';
  }
  return null;
}

export default async function handler(req: Req, res: Res) {
  try {
    await syncElectionLifecycle();
    if (req.method === 'GET') {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const electionId = url.searchParams.get('election_id');
      const credential = url.searchParams.get('credential');
      if (!electionId || !credential) {
        return json(res, 400, { error: 'election_id and credential required' });
      }
      const [election] = await db
        .select()
        .from(elections)
        .where(eq(elections.id, electionId));
      if (!election) return json(res, 404, { error: 'Election not found' });
      const closed = votingError(election);
      if (closed) return json(res, 400, { error: closed });
      const [anonCred] = await db
        .select()
        .from(anonymousVotingCredentials)
        .where(
          and(
            eq(anonymousVotingCredentials.credential_hash, hashToken(credential)),
            eq(anonymousVotingCredentials.election_id, electionId),
            eq(anonymousVotingCredentials.is_used, false)
          )
        );
      if (!anonCred) return json(res, 400, { error: 'Invalid or already used voting credential' });
      const positionList = await db
        .select()
        .from(positions)
        .where(eq(positions.election_id, electionId))
        .orderBy(asc(positions.display_order));
      const candidateList = await db
        .select({
          id: candidates.id,
          full_name: candidates.full_name,
          position_id: candidates.position_id,
          photo_url: candidates.photo_url,
          biography: candidates.biography,
          manifesto: candidates.manifesto,
          display_order: candidates.display_order,
        })
        .from(candidates)
        .where(
          and(
            eq(candidates.election_id, electionId),
            eq(candidates.is_approved, true),
            eq(candidates.is_withdrawn, false),
            eq(candidates.is_disqualified, false)
          )
        )
        .orderBy(asc(candidates.display_order));
      return json(res, 200, {
        election: {
          id: election.id,
          name: election.name,
          status: election.status,
          starts_at: election.starts_at,
          ends_at: election.ends_at,
        },
        positions: positionList,
        candidates: candidateList,
      });
    }

    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
    const body = await getBody<{
      election_id: string;
      credential: string;
      selections: Selection[];
    }>(req);
    const { election_id, credential, selections } = body;
    if (!election_id || !credential || !Array.isArray(selections)) {
      return json(res, 400, { error: 'election_id, credential and selections are required' });
    }

    const [election] = await db
      .select()
      .from(elections)
      .where(eq(elections.id, election_id));
    if (!election) return json(res, 404, { error: 'Election not found' });
    const closed = votingError(election);
    if (closed) return json(res, 400, { error: closed });

    // Validate the anonymous credential (hash only, no voter identity stored here).
    const [anonCred] = await db
      .select()
      .from(anonymousVotingCredentials)
      .where(
        and(
          eq(anonymousVotingCredentials.credential_hash, hashToken(credential)),
          eq(anonymousVotingCredentials.election_id, election_id),
          eq(anonymousVotingCredentials.is_used, false)
        )
      );
    if (!anonCred) return json(res, 400, { error: 'Invalid or already used voting credential' });

    const electionPositions = await db
      .select()
      .from(positions)
      .where(eq(positions.election_id, election_id));
    const electionCandidates = await db
      .select()
      .from(candidates)
      .where(eq(candidates.election_id, election_id));

    for (const sel of selections) {
      const position = electionPositions.find((p) => p.id === sel.position_id);
      if (!position) return json(res, 400, { error: 'Invalid position in ballot' });
      if (sel.abstain) {
        if (!position.allow_abstention) {
          return json(res, 400, { error: `Abstention not allowed for ${position.name}` });
        }
        continue;
      }
      if (!Array.isArray(sel.candidate_ids)) {
        return json(res, 400, { error: 'candidate_ids must be an array' });
      }
      const max = position.max_selections ?? 1;
      if (sel.candidate_ids.length > max) {
        return json(res, 400, {
          error: `Too many selections for ${position.name} (max ${max})`,
        });
      }
      for (const cid of sel.candidate_ids) {
        const candidate = electionCandidates.find(
          (c) =>
            c.id === cid &&
            c.position_id === position.id &&
            c.is_approved &&
            !c.is_withdrawn &&
            !c.is_disqualified
        );
        if (!candidate) return json(res, 400, { error: 'Invalid candidate in ballot' });
      }
    }

    const encrypted = election.ballot_public_key
      ? encryptBallotForPublicKey({ election_id, selections }, election.ballot_public_key)
      : encryptBallot({ election_id, selections });
    const [ballot] = await db
      .insert(encryptedBallots)
      .values({
        election_id,
        position_id: null,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        auth_tag: encrypted.auth_tag,
        ephemeral_public_key:
          (encrypted as { ephemeral_public_key?: string }).ephemeral_public_key ?? null,
      })
      .returning();
    const receipt = randomBytes(16).toString('hex');
    const [verification] = await db
      .insert(ballotVerificationRecords)
      .values({ ballot_id: ballot.id, is_valid: true, receipt_hash: hashToken(receipt) })
      .returning();
    await db
      .update(encryptedBallots)
      .set({ verification_record_id: verification.id })
      .where(eq(encryptedBallots.id, ballot.id));
    await db
      .update(anonymousVotingCredentials)
      .set({ is_used: true })
      .where(eq(anonymousVotingCredentials.id, anonCred.id));

    await auditLog({
      action: 'ballot_accepted',
      affectedRecord: 'encrypted_ballots',
      affectedRecordId: ballot.id,
      metadata: { election_id },
    });

    return json(res, 200, { confirmed: true, receipt });
  } catch (error) {
    await handleError(res, error);
  }
}
