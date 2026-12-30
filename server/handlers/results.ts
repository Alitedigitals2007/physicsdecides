import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { certifiedResults, elections, positions, encryptedBallots } from '../../db/schema';
import { isElectionOver } from '../../lib/election-window';
import { ensureUndecidedResultRows } from '../lib/undecided';
import { eq, desc, inArray, count } from 'drizzle-orm';

const NOT_AVAILABLE = 'Results are not available until after the election has ended.';

async function ensureElectionOver(electionId: string | null | undefined): Promise<string | null> {
  if (!electionId) return 'election_id is required';
  const [election] = await db.select().from(elections).where(eq(elections.id, electionId));
  if (!election) return 'Election not found';
  if (!isElectionOver(election)) return NOT_AVAILABLE;
  return null;
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer'], async () => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [result] = await db.select().from(certifiedResults).where(eq(certifiedResults.id, id));
          if (!result) return json(res, 404, { error: 'Result not found' });
          const checkError = await ensureElectionOver(result.election_id);
          if (checkError) return json(res, checkError === 'Election not found' ? 404 : 400, { error: checkError });
          return json(res, 200, { result });
        }
        const electionId = url.searchParams.get('election_id');
        if (electionId) {
          const checkError = await ensureElectionOver(electionId);
          if (checkError) return json(res, checkError === 'Election not found' ? 404 : 400, { error: checkError });
          const list = await db
            .select()
            .from(certifiedResults)
            .where(eq(certifiedResults.election_id, electionId))
            .orderBy(desc(certifiedResults.created_at));
          let results: Array<(typeof list)[number] | Record<string, unknown>> = list;
          if (list.length) {
            const [positionList, ballotCountRows] = await Promise.all([
              db.select().from(positions).where(eq(positions.election_id, electionId)),
              db
                .select({ count: count() })
                .from(encryptedBallots)
                .where(eq(encryptedBallots.election_id, electionId)),
            ]);
            const ballotsCast = Number(ballotCountRows?.[0]?.count ?? 0);
            results = ensureUndecidedResultRows(electionId, list, positionList, ballotsCast);
          }
          return json(res, 200, { results });
        }
        const electionList = await db.select().from(elections);
        const endedIds = electionList.filter((election) => isElectionOver(election)).map((election) => election.id);
        if (!endedIds.length) return json(res, 200, { results: [] });
        const list = await db
          .select()
          .from(certifiedResults)
          .where(inArray(certifiedResults.election_id, endedIds))
          .orderBy(desc(certifiedResults.created_at));
        return json(res, 200, { results: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<any>(req);
        const checkError = await ensureElectionOver(body.election_id);
        if (checkError) return json(res, checkError === 'Election not found' ? 404 : 400, { error: checkError });
        const [result] = await db.insert(certifiedResults).values(body).returning();
        return json(res, 201, { result });
      }

      if (req.method === 'PATCH' && id) {
        const [existing] = await db.select().from(certifiedResults).where(eq(certifiedResults.id, id));
        if (!existing) return json(res, 404, { error: 'Result not found' });
        const checkError = await ensureElectionOver(existing.election_id);
        if (checkError) return json(res, checkError === 'Election not found' ? 404 : 400, { error: checkError });
        const body = await getBody(req);
        const [result] = await db.update(certifiedResults).set(body).where(eq(certifiedResults.id, id)).returning();
        return json(res, 200, { result });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
