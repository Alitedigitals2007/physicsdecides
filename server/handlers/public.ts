import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { json, handleError } from '../lib/response';
import { elections, positions, candidates, certifiedResults } from '../../db/schema';
import { eq, and, inArray, desc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const electionId = url.searchParams.get('election_id');

    if (!electionId) {
      const list = await db
        .select({
          id: elections.id,
          name: elections.name,
          type: elections.type,
          session: elections.session,
          description: elections.description,
          status: elections.status,
          starts_at: elections.starts_at,
          ends_at: elections.ends_at,
        })
        .from(elections)
        .where(eq(elections.is_public, true))
        .orderBy(desc(elections.created_at));
      return json(res, 200, { elections: list });
    }

    const [election] = await db
      .select({
        id: elections.id,
        name: elections.name,
        type: elections.type,
        session: elections.session,
        description: elections.description,
        status: elections.status,
        starts_at: elections.starts_at,
        ends_at: elections.ends_at,
        is_public: elections.is_public,
        branding: elections.branding,
      })
      .from(elections)
      .where(eq(elections.id, electionId));
    if (!election || !election.is_public) {
      return json(res, 404, { error: 'Election not found' });
    }

    const positionList = await db
      .select({
        id: positions.id,
        name: positions.name,
        description: positions.description,
        seats: positions.seats,
        display_order: positions.display_order,
      })
      .from(positions)
      .where(eq(positions.election_id, electionId))
      .orderBy(positions.display_order);

    const candidateList = await db
      .select({
        id: candidates.id,
        full_name: candidates.full_name,
        biography: candidates.biography,
        manifesto: candidates.manifesto,
        photo_url: candidates.photo_url,
        position_id: candidates.position_id,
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
      );

    let results: unknown[] = [];
    const certified = await db
      .select()
      .from(certifiedResults)
      .where(
        and(
          eq(certifiedResults.election_id, electionId),
          inArray(certifiedResults.state, ['certified', 'officially_declared'])
        )
      );
    if (certified.length) {
      results = certified.map((r) => ({
        position_id: r.position_id,
        candidate_id: r.candidate_id,
        total_votes: r.total_votes,
        percentage: r.percentage,
        state: r.state,
      }));
    }

    return json(res, 200, {
      election,
      positions: positionList,
      candidates: candidateList,
      results,
    });
  } catch (error) {
    await handleError(res, error);
  }
}
