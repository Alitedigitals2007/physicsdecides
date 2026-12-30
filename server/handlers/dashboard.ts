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
  complaints,
  appeals,
} from '../../db/schema';
import { eq, inArray, desc, ne } from 'drizzle-orm';
import { syncElectionLifecycle } from '../../lib/lifecycle';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const electionId = url.searchParams.get('election_id');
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

      await syncElectionLifecycle();
      let electionList = await db
        .select({ id: elections.id, name: elections.name, status: elections.status })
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
            .select({ id: voters.id, election_id: voters.election_id, is_accredited: voters.is_accredited })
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

      // Ballot counts per election (votes cast)
      const ballotRows = electionIds.length
        ? await db
            .select({ id: encryptedBallots.id, election_id: encryptedBallots.election_id })
            .from(encryptedBallots)
            .where(inArray(encryptedBallots.election_id, electionIds))
        : [];
      const votesByElection: Record<string, number> = {};
      for (const b of ballotRows) {
        votesByElection[b.election_id] = (votesByElection[b.election_id] || 0) + 1;
      }

      const totalVoted = Object.values(votesByElection).reduce((a: number, b: number) => a + b, 0);

      // Complaint / appeal totals
      const complaintList = await db
        .select({ id: complaints.id, status: complaints.status })
        .from(complaints);
      const appealList = await db
        .select({ id: appeals.id, status: appeals.status })
        .from(appeals);
      const openComplaints = complaintList.filter((c) => !['resolved', 'dismissed', 'closed'].includes(c.status)).length;
      const openAppeals = appealList.filter((a) => !['resolved', 'dismissed', 'closed'].includes(a.status)).length;

      // Per-election breakdown for live / ongoing elections
      const perElection = electionList.map((el: any) => {
        const evoters = voterRows.filter((v) => v.election_id === el.id);
        const registered = evoters.length;
        const accredited = evoters.filter((v) => v.is_accredited).length;
        const voted = votesByElection[el.id] || 0;
        const yetToVote = Math.max(0, accredited - voted);
        const turnoutPercent = accredited > 0 ? Math.round((voted / accredited) * 100) : 0;
        return {
          id: el.id,
          name: el.name,
          status: el.status,
          registered,
          accredited,
          voted,
          yetToVote,
          turnoutPercent,
        };
      });

      const totalAccredited = voterRows.filter((v) => v.is_accredited).length;
      const yetToVote = Math.max(0, totalAccredited - totalVoted);

      let liveElections = perElection;
      if (electionId) {
        liveElections = perElection.filter((e) => e.id === electionId);
      }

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
        complaints: {
          total: complaintList.length,
          open: openComplaints,
        },
        appeals: {
          total: appealList.length,
          open: openAppeals,
        },
        live: liveElections,
        recentActivity,
      });
  });
} catch (error) {
    await handleError(res, error);
  }
}
