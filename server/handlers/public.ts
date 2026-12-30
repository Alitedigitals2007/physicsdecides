import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { json, handleError } from '../lib/response';
import { elections, positions, candidates, certifiedResults, encryptedBallots, screeningExercises, screeningResults, screeningApplicants } from '../../db/schema';
import { eq, and, inArray, desc, count } from 'drizzle-orm';
import { syncElectionLifecycle } from '../../lib/lifecycle';
import { ensureUndecidedResultRows } from '../lib/undecided';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const electionId = url.searchParams.get('election_id');

    const screeningExerciseId = url.searchParams.get('screening_exercise_id');

    if (!screeningExerciseId) {
      await syncElectionLifecycle();
    }

    if (!electionId && !screeningExerciseId) {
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

    if (screeningExerciseId) {
      const [exercise] = await db
        .select()
        .from(screeningExercises)
        .where(eq(screeningExercises.id, screeningExerciseId));
      if (!exercise) return json(res, 404, { error: 'Screening exercise not found' });

      const results = await db
        .select()
        .from(screeningResults)
        .where(
          and(
            eq(screeningResults.exercise_id, screeningExerciseId),
            eq(screeningResults.state, 'published')
          )
        );
      const applicants = await db
        .select()
        .from(screeningApplicants)
        .where(eq(screeningApplicants.exercise_id, screeningExerciseId));
      return json(res, 200, { exercise, applicants, results });
    }

    if (!electionId) {
      return json(res, 400, { error: 'election_id or screening_exercise_id required' });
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
        max_selections: positions.max_selections,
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
      const ballotCountRows = await db
        .select({ count: count() })
        .from(encryptedBallots)
        .where(eq(encryptedBallots.election_id, electionId));
      const ballotsCast = Number(ballotCountRows?.[0]?.count ?? 0);
      const baseResults = certified.map((r) => ({
        position_id: r.position_id,
        candidate_id: r.candidate_id,
        total_votes: r.total_votes,
        percentage: r.percentage,
        state: r.state,
      }));
      results = ensureUndecidedResultRows(electionId, baseResults, positionList, ballotsCast);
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
