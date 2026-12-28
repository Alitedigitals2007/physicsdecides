import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { json, handleError } from '../lib/response';
import { ballotVerificationRecords, encryptedBallots, tallySessions } from '../../db/schema';
import { hashToken } from '../../lib/tokens';
import { eq, and } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const electionId = url.searchParams.get('election_id');
    const receipt = (url.searchParams.get('receipt') || '').trim();
    if (!electionId || !receipt) {
      return json(res, 400, { error: 'election_id and receipt are required' });
    }
    const [row] = await db
      .select({
        verified_at: ballotVerificationRecords.verified_at,
      })
      .from(ballotVerificationRecords)
      .innerJoin(encryptedBallots, eq(ballotVerificationRecords.ballot_id, encryptedBallots.id))
      .where(
        and(
          eq(ballotVerificationRecords.receipt_hash, hashToken(receipt)),
          eq(encryptedBallots.election_id, electionId)
        )
      );
    if (!row) {
      return json(res, 200, { verified: false });
    }
    const [tally] = await db
      .select()
      .from(tallySessions)
      .where(eq(tallySessions.election_id, electionId));
    return json(res, 200, {
      verified: true,
      recorded_at: row.verified_at,
      tally_status: tally?.status ?? 'pending',
      tally_decrypted: tally?.status === 'decrypted' || !!tally?.decrypted_at,
      election_id: electionId,
    });
  } catch (error) {
    await handleError(res, error);
  }
}
