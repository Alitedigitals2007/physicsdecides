import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError } from '../lib/response';
import { sendCsv, sendXlsx, sendPdf } from '../lib/csv';
import {
  elections,
  positions,
  candidates,
  voters,
  accreditationCredentials,
  certifiedResults,
  complaints,
  electionIncidents,
  officerAssignments,
  platformUsers,
  encryptedBallots,
  screeningExercises,
  screeningApplicants,
  screeningSubmissions,
  screeningAssessments,
  screeningScores,
  screeningResults,
  screeningOfficers,
} from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, and, inArray, desc } from 'drizzle-orm';
import { isElectionOver } from '../../lib/election-window';
import { computeUndecidedByPosition } from '../lib/undecided';

interface ReportColumn {
  key: string;
  label: string;
}

interface ReportMetric {
  label: string;
  value: unknown;
}

interface ReportTable {
  title: string;
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  summary?: ReportMetric[];
  undecidedByPosition?: Record<string, number>;
}

const ELECTION_REPORTS = [
  'summary',
  'candidates',
  'voters',
  'accreditation',
  'turnout',
  'results',
  'complaints',
  'incidents',
  'officers',
] as const;
type ElectionReportType = (typeof ELECTION_REPORTS)[number];

const SCREENING_REPORTS = [
  'summary',
  'applicants',
  'attendance',
  'scores',
  'pass_fail',
  'assessments',
  'officers',
  'final_results',
] as const;
type ScreeningReportType = (typeof SCREENING_REPORTS)[number];

function metricTable(title: string, rows: { metric: string; value: unknown }[]): ReportTable {
  return {
    title,
    columns: [
      { key: 'metric', label: 'Metric' },
      { key: 'value', label: 'Value' },
    ],
    rows,
  };
}

function byName<T extends { full_name: string }>(a: T, b: T) {
  return a.full_name.localeCompare(b.full_name);
}

async function buildElectionReport(
  type: ElectionReportType,
  electionId: string,
  election: typeof elections.$inferSelect
): Promise<ReportTable> {
  const positionList = await db.select().from(positions).where(eq(positions.election_id, electionId));
  const candidateList = await db.select().from(candidates).where(eq(candidates.election_id, electionId));
  const voterList = await db.select().from(voters).where(eq(voters.election_id, electionId));
  const positionName = new Map(positionList.map((p) => [p.id, p.name]));
  const candidateName = new Map(candidateList.map((c) => [c.id, c.full_name]));

  switch (type) {
    case 'summary': {
      const [ballotList, certList, complaintList, incidentList] = await Promise.all([
        db.select({ id: encryptedBallots.id }).from(encryptedBallots).where(eq(encryptedBallots.election_id, electionId)),
        db.select({ id: certifiedResults.id }).from(certifiedResults).where(eq(certifiedResults.election_id, electionId)),
        db.select({ id: complaints.id }).from(complaints).where(eq(complaints.election_id, electionId)),
        db.select({ id: electionIncidents.id }).from(electionIncidents).where(eq(electionIncidents.election_id, electionId)),
      ]);
      const accredited = voterList.filter((v) => v.is_accredited).length;
      const approvedCandidates = candidateList.filter(
        (c) => c.is_approved && !c.is_withdrawn && !c.is_disqualified
      ).length;
      return metricTable(`Election Summary — ${election.name}`, [
        { metric: 'Election', value: election.name },
        { metric: 'Type', value: election.type },
        { metric: 'Session', value: election.session },
        { metric: 'Status', value: election.status },
        { metric: 'Starts at', value: election.starts_at },
        { metric: 'Ends at', value: election.ends_at },
        { metric: 'Positions', value: positionList.length },
        { metric: 'Candidates', value: candidateList.length },
        { metric: 'Approved candidates', value: approvedCandidates },
        { metric: 'Registered voters', value: voterList.length },
        { metric: 'Accredited voters', value: accredited },
        { metric: 'Ballots cast', value: ballotList.length },
        { metric: 'Certified result rows', value: certList.length },
        { metric: 'Complaints', value: complaintList.length },
        { metric: 'Incidents', value: incidentList.length },
      ]);
    }

    case 'candidates': {
      const positionOrder = new Map(positionList.map((p) => [p.id, p.display_order]));
      const sorted = [...candidateList].sort((a, b) => {
        const pa = positionOrder.get(a.position_id ?? '') ?? 0;
        const pb = positionOrder.get(b.position_id ?? '') ?? 0;
        return pa - pb || a.display_order - b.display_order || a.full_name.localeCompare(b.full_name);
      });
      return {
        title: `Candidate Register — ${election.name}`,
        columns: [
          { key: 'position', label: 'Position' },
          { key: 'candidate', label: 'Candidate' },
          { key: 'email', label: 'Email' },
          { key: 'departmental_identifier', label: 'Departmental ID' },
          { key: 'screening_status', label: 'Screening Status' },
          { key: 'approved', label: 'Approved' },
          { key: 'withdrawn', label: 'Withdrawn' },
          { key: 'disqualified', label: 'Disqualified' },
        ],
        rows: sorted.map((c) => ({
          position: c.position_id ? positionName.get(c.position_id) ?? '' : '',
          candidate: c.full_name,
          email: c.email ?? '',
          departmental_identifier: c.departmental_identifier ?? '',
          screening_status: c.screening_status ?? '',
          approved: c.is_approved ? 'Yes' : 'No',
          withdrawn: c.is_withdrawn ? 'Yes' : 'No',
          disqualified: c.is_disqualified ? 'Yes' : 'No',
        })),
      };
    }

    case 'voters': {
      const sorted = [...voterList].sort(byName);
      return {
        title: `Voter Register — ${election.name}`,
        columns: [
          { key: 'full_name', label: 'Name' },
          { key: 'email', label: 'Email' },
          { key: 'departmental_identifier', label: 'Departmental ID' },
          { key: 'level', label: 'Level' },
          { key: 'class_group', label: 'Class Group' },
          { key: 'eligibility_status', label: 'Eligibility Status' },
          { key: 'accredited', label: 'Accredited' },
          { key: 'created_at', label: 'Registered At' },
        ],
        rows: sorted.map((v) => ({
          full_name: v.full_name,
          email: v.email ?? '',
          departmental_identifier: v.departmental_identifier ?? '',
          level: v.level ?? '',
          class_group: v.class_group ?? '',
          eligibility_status: v.eligibility_status ?? '',
          accredited: v.is_accredited ? 'Yes' : 'No',
          created_at: v.created_at,
        })),
      };
    }

    case 'accreditation': {
      const rows = await db
        .select({
          cred: accreditationCredentials,
          voter_name: voters.full_name,
          voter_email: voters.email,
        })
        .from(accreditationCredentials)
        .leftJoin(voters, eq(accreditationCredentials.voter_id, voters.id))
        .where(eq(accreditationCredentials.election_id, electionId))
        .orderBy(desc(accreditationCredentials.created_at));
      return {
        title: `Accreditation Report — ${election.name}`,
        columns: [
          { key: 'voter_name', label: 'Voter' },
          { key: 'voter_email', label: 'Email' },
          { key: 'status', label: 'Status' },
          { key: 'expires_at', label: 'Expires At' },
          { key: 'used_at', label: 'Used At' },
          { key: 'created_at', label: 'Issued At' },
        ],
        rows: rows.map((r) => ({
          voter_name: r.voter_name ?? '',
          voter_email: r.voter_email ?? '',
          status: r.cred.status,
          expires_at: r.cred.expires_at,
          used_at: r.cred.used_at,
          created_at: r.cred.created_at,
        })),
      };
    }

    case 'turnout': {
      const ballotList = await db
        .select({ id: encryptedBallots.id })
        .from(encryptedBallots)
        .where(eq(encryptedBallots.election_id, electionId));
      const registered = voterList.length;
      const accredited = voterList.filter((v) => v.is_accredited).length;
      const ballots = ballotList.length;
      const pct = (num: number, den: number) => (den ? ((num / den) * 100).toFixed(2) : '0.00');
      return metricTable(`Turnout Report — ${election.name}`, [
        { metric: 'Registered voters', value: registered },
        { metric: 'Accredited voters', value: accredited },
        { metric: 'Ballots cast', value: ballots },
        { metric: 'Accreditation rate (%)', value: pct(accredited, registered) },
        { metric: 'Turnout of accredited (%)', value: pct(ballots, accredited) },
        { metric: 'Turnout of registered (%)', value: pct(ballots, registered) },
      ]);
    }

    case 'results': {
      const [resultList, ballotList] = await Promise.all([
        db.select().from(certifiedResults).where(eq(certifiedResults.election_id, electionId)),
        db
          .select({ id: encryptedBallots.id })
          .from(encryptedBallots)
          .where(eq(encryptedBallots.election_id, electionId)),
      ]);
      const sortedPositions = [...positionList].sort(
        (a, b) => Number(a.display_order ?? 0) - Number(b.display_order ?? 0)
      );
      const positionOrder = new Map(sortedPositions.map((p, index) => [p.id, index]));
      const resultPositionIds = Array.from(new Set(resultList.map((r) => r.position_id ?? '')));
      const orderedPositionIds = [
        ...sortedPositions.map((p) => p.id),
        ...resultPositionIds.filter((positionId) => !positionOrder.has(positionId)),
      ];

      const candidateResults = resultList.filter((r) => Boolean(r.candidate_id));
      const undecidedByPositionId = computeUndecidedByPosition(
        resultList,
        sortedPositions,
        ballotList.length
      );
      const undecidedByPosition: Record<string, number> = {};
      const orderedRows: Record<string, unknown>[] = [];

      for (const positionId of orderedPositionIds) {
        const positionLabel = positionId ? positionName.get(positionId) ?? '' : '';
        const candidateRows = candidateResults
          .filter((r) => (r.position_id ?? '') === positionId)
          .sort((a, b) => {
            const voteDiff = Number(b.total_votes || 0) - Number(a.total_votes || 0);
            if (voteDiff !== 0) return voteDiff;
            const pctDiff = Number(b.percentage || 0) - Number(a.percentage || 0);
            if (pctDiff !== 0) return pctDiff;
            const aName = candidateName.get(a.candidate_id ?? '') ?? '';
            const bName = candidateName.get(b.candidate_id ?? '') ?? '';
            return aName.localeCompare(bName);
          });

        for (const r of candidateRows) {
          orderedRows.push({
            position: positionLabel,
            candidate: candidateName.get(r.candidate_id ?? '') ?? '',
            total_votes: r.total_votes,
            percentage: r.percentage,
            state: r.state,
            certified_at: r.certified_at,
            published_at: r.published_at,
          });
        }

        const undecidedRow = resultList.find(
          (r) => (r.position_id ?? '') === positionId && !r.candidate_id
        );
        const undecidedVotes = undecidedRow
          ? Number(undecidedRow.total_votes || 0)
          : undecidedByPositionId.get(positionId);
        if (positionLabel && undecidedVotes !== undefined) {
          undecidedByPosition[positionLabel] = undecidedVotes;
        }
        if (undecidedRow) {
          orderedRows.push({
            position: positionLabel,
            candidate: 'Undecided',
            total_votes: undecidedRow.total_votes,
            percentage: undecidedRow.percentage,
            state: undecidedRow.state,
            certified_at: undecidedRow.certified_at,
            published_at: undecidedRow.published_at,
            is_undecided: true,
          });
        } else if (undecidedVotes !== undefined) {
          const states = candidateRows.map((r) => String(r.state ?? '')).filter(Boolean);
          const state =
            states.length && states.every((s) => s === 'certified' || s === 'officially_declared')
              ? states[0]
              : states.includes('preliminary') || !states.length
                ? 'preliminary'
                : states[0];
          const pct =
            ballotList.length > 0
              ? ((undecidedVotes / ballotList.length) * 100).toFixed(2)
              : '0.00';
          orderedRows.push({
            position: positionLabel,
            candidate: 'Undecided',
            total_votes: undecidedVotes,
            percentage: pct,
            state,
            certified_at: candidateRows[0]?.certified_at ?? null,
            published_at: candidateRows[0]?.published_at ?? null,
            is_undecided: true,
            is_derived: true,
          });
        }
      }

      const registeredVoters = voterList.length;
      const accreditedVoters = voterList.filter((v) => v.is_accredited).length;
      const votesCast = ballotList.length;
      const turnoutPct = (num: number, den: number) =>
        den > 0 ? ((num / den) * 100).toFixed(2) : '0.00';

      return {
        title: `Results Report — ${election.name}`,
        columns: [
          { key: 'position', label: 'Position' },
          { key: 'candidate', label: 'Candidate' },
          { key: 'total_votes', label: 'Votes' },
          { key: 'percentage', label: 'Percentage' },
          { key: 'state', label: 'State' },
          { key: 'certified_at', label: 'Certified At' },
          { key: 'published_at', label: 'Published At' },
        ],
        rows: orderedRows,
        summary: [
          { label: 'Registered voters', value: registeredVoters },
          { label: 'Accredited voters', value: accreditedVoters },
          { label: 'Votes cast', value: votesCast },
          {
            label: 'Turnout (accredited)',
            value: `${turnoutPct(votesCast, accreditedVoters)}%`,
          },
          {
            label: 'Turnout (registered)',
            value: `${turnoutPct(votesCast, registeredVoters)}%`,
          },
          { label: 'Positions', value: sortedPositions.length },
          { label: 'Candidates', value: candidateList.length },
          { label: 'Status', value: election.status },
        ],
        undecidedByPosition,
      };
    }

    case 'complaints': {
      const complaintList = await db
        .select()
        .from(complaints)
        .where(eq(complaints.election_id, electionId))
        .orderBy(desc(complaints.created_at));
      return {
        title: `Complaint Report — ${election.name}`,
        columns: [
          { key: 'title', label: 'Title' },
          { key: 'category', label: 'Category' },
          { key: 'status', label: 'Status' },
          { key: 'description', label: 'Description' },
          { key: 'decision', label: 'Decision' },
          { key: 'decision_reason', label: 'Decision Reason' },
          { key: 'created_at', label: 'Submitted At' },
          { key: 'resolved_at', label: 'Resolved At' },
        ],
        rows: complaintList.map((c) => ({
          title: c.title,
          category: c.category,
          status: c.status,
          description: c.description,
          decision: c.decision ?? '',
          decision_reason: c.decision_reason ?? '',
          created_at: c.created_at,
          resolved_at: c.resolved_at,
        })),
      };
    }

    case 'incidents': {
      const rows = await db
        .select({ incident: electionIncidents, reporter_name: platformUsers.name })
        .from(electionIncidents)
        .leftJoin(platformUsers, eq(electionIncidents.reported_by, platformUsers.id))
        .where(eq(electionIncidents.election_id, electionId))
        .orderBy(desc(electionIncidents.created_at));
      return {
        title: `Incident Report — ${election.name}`,
        columns: [
          { key: 'title', label: 'Title' },
          { key: 'description', label: 'Description' },
          { key: 'status', label: 'Status' },
          { key: 'reported_by', label: 'Reported By' },
          { key: 'created_at', label: 'Reported At' },
          { key: 'resolved_at', label: 'Resolved At' },
        ],
        rows: rows.map((r) => ({
          title: r.incident.title,
          description: r.incident.description,
          status: r.incident.status,
          reported_by: r.reporter_name ?? '',
          created_at: r.incident.created_at,
          resolved_at: r.incident.resolved_at,
        })),
      };
    }

    case 'officers': {
      const rows = await db
        .select({
          assignment: officerAssignments,
          name: platformUsers.name,
          email: platformUsers.email,
        })
        .from(officerAssignments)
        .leftJoin(platformUsers, eq(officerAssignments.user_id, platformUsers.id))
        .where(eq(officerAssignments.election_id, electionId))
        .orderBy(desc(officerAssignments.created_at));
      return {
        title: `Officer Activity — ${election.name}`,
        columns: [
          { key: 'name', label: 'Officer' },
          { key: 'email', label: 'Email' },
          { key: 'role', label: 'Role' },
          { key: 'assigned_at', label: 'Assigned At' },
        ],
        rows: rows.map((r) => ({
          name: r.name ?? '',
          email: r.email ?? '',
          role: r.assignment.role,
          assigned_at: r.assignment.created_at,
        })),
      };
    }
  }
}

async function buildScreeningReport(
  type: ScreeningReportType,
  exerciseId: string,
  exercise: typeof screeningExercises.$inferSelect
): Promise<ReportTable> {
  const applicantList = await db
    .select()
    .from(screeningApplicants)
    .where(eq(screeningApplicants.exercise_id, exerciseId));
  const applicantIds = applicantList.map((a) => a.id);
  const submissionList = applicantIds.length
    ? await db.select().from(screeningSubmissions).where(inArray(screeningSubmissions.applicant_id, applicantIds))
    : [];
  const submissionIds = submissionList.map((s) => s.id);
  const assessmentList = submissionIds.length
    ? await db.select().from(screeningAssessments).where(inArray(screeningAssessments.submission_id, submissionIds))
    : [];
  const assessmentIds = assessmentList.map((a) => a.id);
  const scoreList = assessmentIds.length
    ? await db.select().from(screeningScores).where(inArray(screeningScores.assessment_id, assessmentIds))
    : [];
  const resultList = await db
    .select()
    .from(screeningResults)
    .where(eq(screeningResults.exercise_id, exerciseId));

  const applicantById = new Map(applicantList.map((a) => [a.id, a]));
  const passMark = Number(exercise.pass_mark ?? 0);
  const sortedApplicants = [...applicantList].sort(byName);

  switch (type) {
    case 'summary': {
      const passed = resultList.filter((r) => Number(r.total_score) >= passMark).length;
      return metricTable(`Screening Summary — ${exercise.title}`, [
        { metric: 'Exercise', value: exercise.title },
        { metric: 'State', value: exercise.state },
        { metric: 'Starts at', value: exercise.starts_at },
        { metric: 'Ends at', value: exercise.ends_at },
        { metric: 'Pass mark', value: exercise.pass_mark },
        { metric: 'Applicants', value: applicantList.length },
        { metric: 'Submissions', value: submissionList.length },
        { metric: 'Assessments', value: assessmentList.length },
        { metric: 'Results computed', value: resultList.length },
        { metric: 'Passed', value: passed },
        { metric: 'Failed', value: resultList.length - passed },
      ]);
    }

    case 'applicants': {
      return {
        title: `Applicant Register — ${exercise.title}`,
        columns: [
          { key: 'full_name', label: 'Applicant' },
          { key: 'email', label: 'Email' },
          { key: 'departmental_identifier', label: 'Departmental ID' },
          { key: 'created_at', label: 'Registered At' },
        ],
        rows: sortedApplicants.map((a) => ({
          full_name: a.full_name,
          email: a.email ?? '',
          departmental_identifier: a.departmental_identifier ?? '',
          created_at: a.created_at,
        })),
      };
    }

    case 'attendance': {
      const submissionByApplicant = new Map<string, typeof screeningSubmissions.$inferSelect>();
      for (const s of submissionList) {
        const existing = submissionByApplicant.get(s.applicant_id);
        if (!existing || s.submitted_at.getTime() > existing.submitted_at.getTime()) {
          submissionByApplicant.set(s.applicant_id, s);
        }
      }
      return {
        title: `Attendance Report — ${exercise.title}`,
        columns: [
          { key: 'applicant', label: 'Applicant' },
          { key: 'email', label: 'Email' },
          { key: 'submitted', label: 'Submitted' },
          { key: 'submitted_at', label: 'Submitted At' },
        ],
        rows: sortedApplicants.map((a) => {
          const sub = submissionByApplicant.get(a.id);
          return {
            applicant: a.full_name,
            email: a.email ?? '',
            submitted: sub ? 'Yes' : 'No',
            submitted_at: sub?.submitted_at ?? '',
          };
        }),
      };
    }

    case 'scores': {
      const rows = resultList
        .map((r) => {
          const applicant = applicantById.get(r.applicant_id);
          return {
            applicant: applicant?.full_name ?? '',
            email: applicant?.email ?? '',
            total_score: r.total_score,
            state: r.state,
            published_at: r.published_at,
          };
        })
        .sort((a, b) => Number(b.total_score) - Number(a.total_score));
      return {
        title: `Score Summary — ${exercise.title}`,
        columns: [
          { key: 'applicant', label: 'Applicant' },
          { key: 'email', label: 'Email' },
          { key: 'total_score', label: 'Total Score' },
          { key: 'state', label: 'State' },
          { key: 'published_at', label: 'Published At' },
        ],
        rows,
      };
    }

    case 'pass_fail': {
      const resultByApplicant = new Map(resultList.map((r) => [r.applicant_id, r]));
      return {
        title: `Pass/Fail Summary — ${exercise.title}`,
        columns: [
          { key: 'applicant', label: 'Applicant' },
          { key: 'email', label: 'Email' },
          { key: 'score', label: 'Score' },
          { key: 'pass_mark', label: 'Pass Mark' },
          { key: 'outcome', label: 'Outcome' },
          { key: 'state', label: 'State' },
        ],
        rows: sortedApplicants.map((a) => {
          const result = resultByApplicant.get(a.id);
          const score = result ? Number(result.total_score) : null;
          return {
            applicant: a.full_name,
            email: a.email ?? '',
            score: score ?? '',
            pass_mark: passMark,
            outcome: score === null ? 'Not scored' : score >= passMark ? 'Pass' : 'Fail',
            state: result?.state ?? 'no result',
          };
        }),
      };
    }

    case 'assessments': {
      if (!assessmentIds.length) {
        return {
          title: `Reviewer Assessments — ${exercise.title}`,
          columns: [
            { key: 'applicant', label: 'Applicant' },
            { key: 'officer', label: 'Officer' },
            { key: 'officer_email', label: 'Officer Email' },
            { key: 'draft', label: 'Draft' },
            { key: 'submitted_at', label: 'Submitted At' },
            { key: 'total_awarded', label: 'Total Awarded' },
          ],
          rows: [],
        };
      }
      const officerIds = [...new Set(assessmentList.map((a) => a.officer_id).filter(Boolean))];
      const officerList = officerIds.length
        ? await db.select().from(platformUsers).where(inArray(platformUsers.id, officerIds))
        : [];
      const officerById = new Map(officerList.map((o) => [o.id, o]));
      const submissionById = new Map(submissionList.map((s) => [s.id, s]));
      const awardedByAssessment = new Map<string, number>();
      for (const sc of scoreList) {
        awardedByAssessment.set(
          sc.assessment_id,
          (awardedByAssessment.get(sc.assessment_id) ?? 0) + Number(sc.score ?? 0)
        );
      }
      return {
        title: `Reviewer Assessments — ${exercise.title}`,
        columns: [
          { key: 'applicant', label: 'Applicant' },
          { key: 'officer', label: 'Officer' },
          { key: 'officer_email', label: 'Officer Email' },
          { key: 'draft', label: 'Draft' },
          { key: 'submitted_at', label: 'Submitted At' },
          { key: 'total_awarded', label: 'Total Awarded' },
        ],
        rows: assessmentList.map((a) => {
          const sub = submissionById.get(a.submission_id);
          const applicant = sub ? applicantById.get(sub.applicant_id) : undefined;
          const officer = officerById.get(a.officer_id);
          return {
            applicant: applicant?.full_name ?? '',
            officer: officer?.name ?? '',
            officer_email: officer?.email ?? '',
            draft: a.is_draft ? 'Yes' : 'No',
            submitted_at: a.submitted_at,
            total_awarded: awardedByAssessment.get(a.id) ?? 0,
          };
        }),
      };
    }

    case 'officers': {
      const rows = await db
        .select({ officer: screeningOfficers, name: platformUsers.name, email: platformUsers.email })
        .from(screeningOfficers)
        .leftJoin(platformUsers, eq(screeningOfficers.user_id, platformUsers.id))
        .where(eq(screeningOfficers.exercise_id, exerciseId));
      return {
        title: `Screening Officer Activity — ${exercise.title}`,
        columns: [
          { key: 'name', label: 'Officer' },
          { key: 'email', label: 'Email' },
          { key: 'assigned_at', label: 'Assigned At' },
        ],
        rows: rows.map((r) => ({
          name: r.name ?? '',
          email: r.email ?? '',
          assigned_at: r.officer.assigned_at,
        })),
      };
    }

    case 'final_results': {
      const resultByApplicant = new Map(resultList.map((r) => [r.applicant_id, r]));
      const rows = sortedApplicants
        .filter((a) => {
          const st = resultByApplicant.get(a.id)?.state;
          return st === 'approved' || st === 'published';
        })
        .map((a) => {
          const result = resultByApplicant.get(a.id)!;
          const score = Number(result.total_score);
          return {
            applicant: a.full_name,
            email: a.email ?? '',
            total_score: result.total_score,
            outcome: score >= passMark ? 'Pass' : 'Fail',
            state: result.state,
            published_at: result.published_at,
          };
        });
      return {
        title: `Final Approved Results — ${exercise.title}`,
        columns: [
          { key: 'applicant', label: 'Applicant' },
          { key: 'email', label: 'Email' },
          { key: 'total_score', label: 'Total Score' },
          { key: 'outcome', label: 'Outcome' },
          { key: 'state', label: 'State' },
          { key: 'published_at', label: 'Published At' },
        ],
        rows,
      };
    }
  }
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer', 'screening_officer'], async (user) => {
      if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const type = url.searchParams.get('type') || '';
      const format = url.searchParams.get('format') || 'json';
      const electionId = url.searchParams.get('election_id');
      const exerciseId = url.searchParams.get('screening_exercise_id');
      const isElectionType = (ELECTION_REPORTS as readonly string[]).includes(type);
      const isScreeningType = (SCREENING_REPORTS as readonly string[]).includes(type);
      const scopeParam = url.searchParams.get('scope');
      if (scopeParam && scopeParam !== 'election' && scopeParam !== 'screening') {
        return json(res, 400, { error: 'scope must be election or screening' });
      }
      const scope =
        scopeParam || (isScreeningType && exerciseId && !electionId ? 'screening' : 'election');

      let table: ReportTable;
      let targetId: string;

      if (scope === 'screening') {
        if (!isScreeningType) return json(res, 400, { error: 'Unknown or missing report type' });
        if (!['platform_owner', 'screening_officer'].includes(user.role)) {
          return json(res, 403, { error: 'Forbidden' });
        }
        if (!exerciseId) return json(res, 400, { error: 'screening_exercise_id is required' });
        const [exercise] = await db
          .select()
          .from(screeningExercises)
          .where(eq(screeningExercises.id, exerciseId));
        if (!exercise) return json(res, 404, { error: 'Screening exercise not found' });
        table = await buildScreeningReport(type as ScreeningReportType, exerciseId, exercise);
        targetId = exerciseId;
      } else {
        if (!isElectionType) return json(res, 400, { error: 'Unknown or missing report type' });
        if (!['platform_owner', 'election_officer'].includes(user.role)) {
          return json(res, 403, { error: 'Forbidden' });
        }
        if (!electionId) return json(res, 400, { error: 'election_id is required' });
        const [election] = await db.select().from(elections).where(eq(elections.id, electionId));
        if (!election) return json(res, 404, { error: 'Election not found' });
        if (!isElectionOver(election)) {
          return json(res, 400, {
            error: 'Election reports are not available until after the election has ended.',
          });
        }
        table = await buildElectionReport(type as ElectionReportType, electionId, election);
        targetId = electionId;
      }

      await auditLog({
        actorId: user.id,
        action: 'report_generated',
        affectedRecord: 'reports',
        affectedRecordId: targetId,
        metadata: { type, format },
      });

      if (format === 'csv') {
        return sendCsv(res, `${type}-${targetId}.csv`, table.columns, table.rows);
      }
      if (format === 'xlsx' || format === 'excel') {
        return sendXlsx(
          res,
          `${type}-${targetId}.xlsx`,
          table.columns,
          table.rows,
          type.replace(/_/g, ' ').slice(0, 31)
        );
      }
      if (format === 'pdf') {
        return sendPdf(
          res,
          `${type}-${targetId}.pdf`,
          table.columns,
          table.rows,
          table.title || `${type.replace(/_/g, ' ')} Report`,
          {
            summary: table.summary,
            undecidedByPosition: table.undecidedByPosition,
          }
        );
      }

      return json(res, 200, { report: table });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
