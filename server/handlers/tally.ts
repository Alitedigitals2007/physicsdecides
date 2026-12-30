import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import {
  elections,
  encryptedBallots,
  tallySessions,
  trusteeRecords,
  certifiedResults,
  candidates,
  positions,
} from '../../db/schema';
import { decryptBallot, decryptBallotWithPrivateKey, generateElectionKeyPair } from '../../lib/ballot';
import { isElectionOver } from '../../lib/election-window';
import {
  splitSecret,
  reconstructSecret,
  formatShare,
  parseShare,
  normalizeShare,
  hashShare,
} from '../../lib/shamir';
import { auditLog } from '../../lib/audit';
import { notifyRoles } from '../../lib/notifications';
import { eq, and, count } from 'drizzle-orm';

/**
 * Secret voting tally control endpoint.
 *
 * Elections with a configured ballot public key use X25519 ECIES ballot
 * encryption with the private key Shamir-split among trustees. Decryption
 * requires at least `threshold` valid trustee key shares.
 *
 * WARNING: This is a custom implementation. It is NOT an end-to-end
 * verifiable voting protocol and must be independently reviewed before a
 * real departmental election (spec §10, §26).
 */

const LOCKED_STATUSES = ['tally', 'verification', 'certified', 'archived'];

async function redactedTrustees(sessionId: string) {
  return db
    .select({
      id: trusteeRecords.id,
      trustee_name: trusteeRecords.trustee_name,
      share_index: trusteeRecords.share_index,
      has_submitted: trusteeRecords.has_submitted,
      created_at: trusteeRecords.created_at,
    })
    .from(trusteeRecords)
    .where(eq(trusteeRecords.tally_session_id, sessionId))
    .orderBy(trusteeRecords.share_index);
}

function ballotCountValue(rows: unknown): number {
  const arr = rows as { count: number }[] | undefined;
  return Number(arr?.[0]?.count ?? 0);
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id =
        (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) ||
        url.searchParams.get('id') ||
        undefined;

      if (req.method === 'GET') {
        if (id) {
          const [session] = await db.select().from(tallySessions).where(eq(tallySessions.id, id));
          if (!session) return json(res, 404, { error: 'Tally session not found' });
          const [election] = await db
            .select()
            .from(elections)
            .where(eq(elections.id, session.election_id));
          const ballotCount = await db
            .select({ count: count() })
            .from(encryptedBallots)
            .where(eq(encryptedBallots.election_id, session.election_id));
          const trustees = await redactedTrustees(session.id);
          return json(res, 200, {
            tally: session,
            election,
            ballotCount: ballotCountValue(ballotCount),
            trusteeCount: trustees.length,
            trusteeSubmitted: trustees.filter((t) => t.has_submitted).length,
            trustees,
          });
        }
        const electionId = url.searchParams.get('election_id');
        if (electionId) {
          const [session] = await db
            .select()
            .from(tallySessions)
            .where(eq(tallySessions.election_id, electionId));
          if (!session) return json(res, 200, { tally: null, trustees: [], ballotCount: 0 });
          const trustees = await redactedTrustees(session.id);
          const ballotCount = await db
            .select({ count: count() })
            .from(encryptedBallots)
            .where(eq(encryptedBallots.election_id, electionId));
          return json(res, 200, {
            tally: session,
            trustees,
            ballotCount: ballotCountValue(ballotCount),
          });
        }
        const list = await db.select().from(tallySessions);
        return json(res, 200, { tallySessions: list });
      }

      if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
      const body = await getBody(req);
      const { action, election_id } = body;

      if (action === 'open_voting') {
        if (!election_id) return json(res, 400, { error: 'election_id required' });
        const [election] = await db.select().from(elections).where(eq(elections.id, election_id));
        if (!election) return json(res, 404, { error: 'Election not found' });
        if (LOCKED_STATUSES.includes(election.status) || isElectionOver(election)) {
          return json(res, 400, { error: 'Election cannot be reopened once voting has ended' });
        }
        const names: string[] = Array.isArray(body.trustees)
          ? body.trustees
              .map((t: unknown) => (typeof t === 'string' ? t.trim() : ''))
              .filter((t: string) => t.length > 0)
          : [];
        if (names.length < 2) {
          return json(res, 400, { error: 'At least two trustees are required' });
        }
        if (new Set(names).size !== names.length) {
          return json(res, 400, { error: 'Trustee names must be unique' });
        }
        const threshold = Number(body.threshold);
        if (!Number.isInteger(threshold) || threshold < 2 || threshold > names.length) {
          return json(res, 400, {
            error: `threshold must be an integer between 2 and ${names.length}`,
          });
        }
        const existingBallots = await db
          .select({ count: count() })
          .from(encryptedBallots)
          .where(eq(encryptedBallots.election_id, election_id));
        if (ballotCountValue(existingBallots) > 0) {
          return json(res, 400, {
            error: 'Cannot provision new ballot keys after ballots have been cast',
          });
        }

        const { publicKey, privateKey } = generateElectionKeyPair();
        const shares = splitSecret(privateKey, threshold, names.length);
        privateKey.fill(0);
        const formatted = shares.map((share, idx) => ({
          trustee_name: names[idx],
          index: share.index,
          share: formatShare(share),
        }));

        await db.delete(tallySessions).where(eq(tallySessions.election_id, election_id));
        const [session] = await db
          .insert(tallySessions)
          .values({ election_id, status: 'provisioned', threshold })
          .returning();
        for (const item of formatted) {
          await db.insert(trusteeRecords).values({
            tally_session_id: session.id,
            trustee_name: item.trustee_name,
            share_index: item.index,
            key_share: hashShare(item.share),
            has_submitted: false,
          });
        }
        await db
          .update(elections)
          .set({ status: 'voting', ballot_public_key: publicKey, updated_at: new Date() })
          .where(eq(elections.id, election_id));
        await auditLog({
          actorId: user.id,
          action: 'voting_opened',
          affectedRecord: 'elections',
          affectedRecordId: election_id,
          metadata: {
            tally_session_id: session.id,
            threshold,
            trustees: names.length,
            key_scheme: 'x25519-shs',
          },
        });
        await notifyRoles(
          ['election_officer'],
          {
            title: 'Voting opened',
            message: `Voting is now open for ${election.name}.`,
            type: 'election',
          },
          { excludeUserId: user.id }
        );
        return json(res, 200, {
          tally: session,
          publicKey,
          threshold,
          trustees: formatted,
        });
      }

      if (action === 'close_voting') {
        if (!election_id) return json(res, 400, { error: 'election_id required' });
        const [election] = await db.select().from(elections).where(eq(elections.id, election_id));
        if (!election) return json(res, 404, { error: 'Election not found' });
        const [existing] = await db
          .select()
          .from(tallySessions)
          .where(eq(tallySessions.election_id, election_id));
        let session = existing;
        if (!session) {
          [session] = await db
            .insert(tallySessions)
            .values({ election_id, status: 'closed', closed_at: new Date() })
            .returning();
        } else {
          const [updated] = await db
            .update(tallySessions)
            .set({ status: 'closed', closed_at: existing.closed_at ?? new Date() })
            .where(eq(tallySessions.id, existing.id))
            .returning();
          session = updated;
        }
        await db.update(elections).set({ status: 'tally' }).where(eq(elections.id, election_id));
        await auditLog({
          actorId: user.id,
          action: 'voting_closed',
          affectedRecord: 'elections',
          affectedRecordId: election_id,
          metadata: { tally_session_id: session.id },
        });
        return json(res, 200, { tally: session });
      }

      if (action === 'submit_key_share') {
        if (!election_id) return json(res, 400, { error: 'election_id required' });
        const { trustee_name, key_share } = body;
        if (!trustee_name || !key_share) {
          return json(res, 400, { error: 'trustee_name and key_share are required' });
        }
        const [tally] = await db
          .select()
          .from(tallySessions)
          .where(eq(tallySessions.election_id, election_id));
        if (!tally) return json(res, 400, { error: 'No tally session. Open voting first.' });
        if (tally.status === 'decrypted') {
          return json(res, 400, { error: 'Tally has already been decrypted' });
        }
        if (!tally.threshold) {
          return json(res, 400, { error: 'This election does not use trustee threshold decryption' });
        }
        const [trustee] = await db
          .select()
          .from(trusteeRecords)
          .where(
            and(
              eq(trusteeRecords.tally_session_id, tally.id),
              eq(trusteeRecords.trustee_name, trustee_name)
            )
          );
        if (!trustee) return json(res, 404, { error: 'Trustee not found' });
        let normalized: string;
        try {
          normalized = normalizeShare(String(key_share));
        } catch (err) {
          return json(res, 400, { error: err instanceof Error ? err.message : 'Invalid key share' });
        }
        if (hashShare(normalized) !== trustee.key_share) {
          return json(res, 400, { error: 'Key share does not match this trustee' });
        }
        const parsed = parseShare(normalized);
        if (trustee.share_index !== null && parsed.index !== trustee.share_index) {
          return json(res, 400, { error: 'Key share index does not match this trustee' });
        }
        await db
          .update(trusteeRecords)
          .set({ submitted_share: normalized, has_submitted: true })
          .where(eq(trusteeRecords.id, trustee.id));
        await auditLog({
          actorId: user.id,
          action: 'key_share_submitted',
          affectedRecord: 'trustee_records',
          affectedRecordId: trustee.id,
          metadata: { tally_session_id: tally.id, trustee_name: trustee.trustee_name },
        });
        return json(res, 200, {
          trustee: {
            id: trustee.id,
            trustee_name: trustee.trustee_name,
            share_index: trustee.share_index,
            has_submitted: true,
          },
        });
      }

      if (action === 'decrypt_tally') {
        if (!election_id) return json(res, 400, { error: 'election_id required' });
        const [election] = await db.select().from(elections).where(eq(elections.id, election_id));
        if (!election) return json(res, 404, { error: 'Election not found' });
        if (!isElectionOver(election)) {
          return json(res, 400, {
            error: 'Decryption is not available until after the election has ended. Close voting or wait for the voting window to end.',
          });
        }
        // Ensure a tally session exists; create one if missing so decryption always has a record
        let [tally] = await db
          .select()
          .from(tallySessions)
          .where(eq(tallySessions.election_id, election_id));
        if (!tally) {
          [tally] = await db
            .insert(tallySessions)
            .values({ election_id, status: 'closed', closed_at: new Date() })
            .returning();
          await db
            .update(elections)
            .set({ status: 'tally' })
            .where(eq(elections.id, election_id));
        }

        const ballotList = await db
          .select()
          .from(encryptedBallots)
          .where(eq(encryptedBallots.election_id, election_id));

        let privateKeyRaw: Buffer | null = null;
        if (election.ballot_public_key) {
          if (!tally.threshold) {
            return json(res, 400, {
              error: 'Trustee threshold is not configured for this election',
            });
          }
          const trustees = await db
            .select()
            .from(trusteeRecords)
            .where(eq(trusteeRecords.tally_session_id, tally.id));
          const submitted = trustees.filter((t) => t.has_submitted && t.submitted_share);
          if (submitted.length < tally.threshold) {
            return json(res, 400, {
              error: `Need ${tally.threshold} trustee key shares to decrypt; ${submitted.length} submitted so far`,
            });
          }
          const parsedShares = [];
          for (const trustee of submitted) {
            const normalized = normalizeShare(trustee.submitted_share!);
            if (hashShare(normalized) !== trustee.key_share) {
              return json(res, 400, {
                error: `Submitted share verification failed for trustee ${trustee.trustee_name}`,
              });
            }
            parsedShares.push(parseShare(normalized));
          }
          try {
            privateKeyRaw = reconstructSecret(parsedShares);
          } catch (err) {
            return json(res, 400, {
              error: err instanceof Error ? err.message : 'Could not reconstruct decryption key',
            });
          }
        } else {
          const unsubmitted = await db
            .select({ count: count() })
            .from(trusteeRecords)
            .where(
              and(
                eq(trusteeRecords.tally_session_id, tally.id),
                eq(trusteeRecords.has_submitted, false)
              )
            );
          if (ballotCountValue(unsubmitted) > 0) {
            return json(res, 400, { error: 'Not all trustees have submitted key shares' });
          }
        }

        const [electionCandidates, electionPositions] = await Promise.all([
          db.select().from(candidates).where(eq(candidates.election_id, election_id)),
          db.select().from(positions).where(eq(positions.election_id, election_id)),
        ]);
        const candidateIdsByPosition = new Map<string, Set<string>>();
        for (const candidate of electionCandidates) {
          if (!candidate.position_id) continue;
          const set = candidateIdsByPosition.get(candidate.position_id) ?? new Set<string>();
          set.add(candidate.id);
          candidateIdsByPosition.set(candidate.position_id, set);
        }
        const undecidedCounts = new Map<string, number>(
          electionPositions.map((position) => [position.id, 0])
        );
        const totals = new Map<string, number>();
        let failedDecryptions = 0;
        for (const ballot of ballotList) {
          try {
            let payload: {
              selections?: Array<{
                position_id: string;
                candidate_ids?: string[];
                abstain?: boolean;
              }>;
            };
            if (ballot.ephemeral_public_key) {
              if (!privateKeyRaw) {
                failedDecryptions++;
                continue;
              }
              payload = decryptBallotWithPrivateKey(
                {
                  ciphertext: ballot.ciphertext,
                  iv: ballot.iv,
                  auth_tag: ballot.auth_tag,
                  ephemeral_public_key: ballot.ephemeral_public_key,
                },
                privateKeyRaw,
                election.ballot_public_key ?? undefined
              ) as typeof payload;
            } else {
              payload = decryptBallot({
                ciphertext: ballot.ciphertext,
                iv: ballot.iv,
                auth_tag: ballot.auth_tag,
              }) as typeof payload;
            }
            const votedPositions = new Set<string>();
            for (const sel of payload.selections ?? []) {
              if (sel.abstain) continue;
              const validIds = candidateIdsByPosition.get(sel.position_id) ?? new Set<string>();
              const selectedIds = (sel.candidate_ids ?? []).filter((cid) => validIds.has(cid));
              if (selectedIds.length > 0) votedPositions.add(sel.position_id);
              for (const cid of selectedIds) {
                const key = `${sel.position_id}:${cid}`;
                totals.set(key, (totals.get(key) ?? 0) + 1);
              }
            }
            for (const position of electionPositions) {
              if (!votedPositions.has(position.id)) {
                undecidedCounts.set(position.id, (undecidedCounts.get(position.id) ?? 0) + 1);
              }
            }
          } catch (err) {
            failedDecryptions++;
            console.error('Failed to decrypt ballot', ballot.id, err);
          }
        }
        if (privateKeyRaw) privateKeyRaw.fill(0);

        const [updated] = await db
          .update(tallySessions)
          .set({ status: 'decrypted', decrypted_at: new Date() })
          .where(eq(tallySessions.id, tally.id))
          .returning();
        await db
          .update(trusteeRecords)
          .set({ submitted_share: null })
          .where(eq(trusteeRecords.tally_session_id, tally.id));

        await db
          .delete(certifiedResults)
          .where(eq(certifiedResults.election_id, election_id));
        for (const candidate of electionCandidates) {
          const voteCount = totals.get(`${candidate.position_id}:${candidate.id}`) ?? 0;
          const pct =
            ballotList.length > 0 ? ((voteCount / ballotList.length) * 100).toFixed(2) : '0.00';
          await db.insert(certifiedResults).values({
            election_id,
            position_id: candidate.position_id,
            candidate_id: candidate.id,
            total_votes: voteCount,
            percentage: pct,
            state: 'preliminary',
          });
        }
        for (const position of electionPositions) {
          const undecided = undecidedCounts.get(position.id) ?? 0;
          const pct =
            ballotList.length > 0 ? ((undecided / ballotList.length) * 100).toFixed(2) : '0.00';
          await db.insert(certifiedResults).values({
            election_id,
            position_id: position.id,
            candidate_id: null,
            total_votes: undecided,
            percentage: pct,
            state: 'preliminary',
          });
        }

        await auditLog({
          actorId: user.id,
          action: 'tally_decrypted',
          affectedRecord: 'tally_sessions',
          affectedRecordId: tally.id,
          metadata: {
            ballots: ballotList.length,
            failed_decryptions: failedDecryptions,
            scheme: election.ballot_public_key ? 'x25519-shs' : 'legacy',
          },
        });
        await notifyRoles(
          ['platform_owner', 'election_officer'],
          {
            title: 'Tally decrypted',
            message: `${election.name}: ${ballotList.length} ballot(s) decrypted${failedDecryptions ? ` (${failedDecryptions} failed)` : ''}.`,
            type: 'tally',
          },
          { excludeUserId: user.id }
        );
        return json(res, 200, {
          tally: updated,
          ballotCount: ballotList.length,
          failedDecryptions,
        });
      }

      if (action === 'certify_results') {
        if (!election_id) return json(res, 400, { error: 'election_id required' });
        const [election] = await db.select().from(elections).where(eq(elections.id, election_id));
        if (!election) return json(res, 404, { error: 'Election not found' });
        if (!isElectionOver(election)) {
          return json(res, 400, {
            error: 'Results cannot be certified until after the election has ended.',
          });
        }
        const rows = await db
          .select()
          .from(certifiedResults)
          .where(eq(certifiedResults.election_id, election_id));
        const computed = rows.filter((r) => r.position_id);
        if (!computed.length) {
          return json(res, 400, { error: 'No computed results to certify. Decrypt the tally first.' });
        }
        const certified = [];
        for (const row of computed) {
          const [updated] = await db
            .update(certifiedResults)
            .set({ state: 'certified', certified_by: user.id, certified_at: new Date() })
            .where(eq(certifiedResults.id, row.id))
            .returning();
          certified.push(updated);
        }
        await db
          .update(elections)
          .set({ status: 'certified' })
          .where(eq(elections.id, election_id));
        await auditLog({
          actorId: user.id,
          action: 'results_certified',
          affectedRecord: 'certified_results',
          affectedRecordId: election_id,
          metadata: { election_id, rows: certified.length },
        });
        await notifyRoles(
          ['platform_owner', 'election_officer'],
          {
            title: 'Results certified',
            message: `${election_id}: ${certified.length} result row(s) certified.`,
            type: 'tally',
          },
          { excludeUserId: user.id }
        );
        return json(res, 200, { result: certified[0], certified });
      }

      return json(res, 400, { error: 'Unknown action' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
