import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError } from '../lib/response';
import {
  elections,
  voters,
  screeningExercises,
  screeningApplicants,
  platformUsers,
  auditLogs,
  electionOfficers,
  screeningOfficers,
  encryptedBallots,
} from '../../db/schema';
import { eq, inArray, desc, ne } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    await withAuth(req, res, ['platform_owner', 'election_officer', 'screening_officer'], async (user) => {
      if (user.role === 'screening_officer') {
        const assignments = await db
          .select({ exercise_id: screeningOfficers.exercise_id })
          .from(screeningOfficers)
          .where(eq(screeningOfficers.user_id, user.id));
        const ids = assignments.map((a) => a.exercise_id);
        const exercises = ids.length
          ? await db.select().from(screeningExercises).where(inArray(screeningExercises.id, ids))
          : [];
        const applicants = ids.length
          ? await db
              .select({ id: screeningApplicants.id, exercise_id: screeningApplicants.exercise_id })
              .from(screeningApplicants)
              .where(inArray(screeningApplicants.exercise_id, ids))
          : [];
        return json(res, 200, {
          screening: {
            exercises: exercises.length,
            inProgress: exercises.filter((e) => e.state !== 'archived' && e.state !== 'published').length,
            applicants: applicants.length,
          },
        });
      }

      let electionList = await db
        .select({ id: elections.id, status: elections.status })
        .from(elections);
      if (user.role === 'election_officer') {
        const assigned = await db
          .select({ election_id: electionOfficers.election_id })
          .from(electionOfficers)
          .where(eq(electionOfficers.user_id, user.id));
        const ids = assigned.map((a) => a.election_id);
        electionList = electionList.filter((e) => ids.includes(e.id));
      }
      const electionIds = electionList.map((e) => e.id);
      const byStatus = (status: string) => electionList.filter((e) => e.status === status).length;

      const voterRows = electionIds.length
        ? await db
            .select({ is_accredited: voters.is_accredited })
            .from(voters)
            .where(inArray(voters.election_id, electionIds))
        : [];

      let screeningInProgress = 0;
      let officerCount = 0;
      if (user.role === 'platform_owner') {
        const exercises = await db
          .select({ state: screeningExercises.state })
          .from(screeningExercises);
        screeningInProgress = exercises.filter(
          (e) => e.state !== 'archived' && e.state !== 'published'
        ).length;
        const officers = await db
          .select({ id: platformUsers.id })
          .from(platformUsers)
          .where(ne(platformUsers.role, 'platform_owner'));
        officerCount = officers.length;
      }

      const recentActivity = await db
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          affected_record: auditLogs.affected_record,
          affected_record_id: auditLogs.affected_record_id,
          timestamp: auditLogs.timestamp,
          actor_id: auditLogs.actor_id,
        })
        .from(auditLogs)
        .orderBy(desc(auditLogs.timestamp))
        .limit(10);

      // Ballot counts (votes cast) across accessible elections
      let totalVoted = 0;
      if (electionIds.length) {
        const ballotRows = await db
          .select()
          .from(encryptedBallots)
          .where(inArray(encryptedBallots.election_id, electionIds));
        totalVoted = ballotRows.length;
      }

      const totalAccredited = voterRows.filter((v) => v.is_accredited).length;
      const yetToVote = totalAccredited - totalVoted;

      return json(res, 200, {
        elections: {
          total: electionList.length,
          draft: byStatus('draft'),
          upcoming: byStatus('registration') + byStatus('nomination') + byStatus('accreditation'),
          active: byStatus('voting') + byStatus('campaign') + byStatus('screening'),
          completed: byStatus('certified') + byStatus('verification') + byStatus('tally'),
          archived: byStatus('archived'),
        },
        voters: {
          registered: voterRows.length,
          accredited: totalAccredited,
          voted: totalVoted,
          yetToVote: yetToVote,
        },
        screening: { inProgress: screeningInProgress },
        officers: { count: officerCount },
        recentActivity,
      });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
