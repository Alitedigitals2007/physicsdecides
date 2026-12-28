import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import {
  archives,
  platformUsers,
  elections,
  positions,
  candidates,
  certifiedResults,
  complaints,
  electionIncidents,
  electionStages,
  electionSettings,
  electionOfficers,
  tallySessions,
  trusteeRecords,
  decryptionApprovals,
  encryptedBallots,
  voters,
  screeningExercises,
  screeningSections,
  screeningFields,
  screeningApplicants,
  screeningSubmissions,
  screeningAssessments,
  screeningScores,
  screeningResults,
  screeningApprovals,
  screeningOfficers,
  screeningAssignments,
} from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, and, or, ilike, isNotNull, desc, lt, inArray, count, type SQL } from 'drizzle-orm';

const ARCHIVE_GET_ROLES = ['platform_owner', 'election_officer', 'screening_officer'];

function countValue(rows: unknown): number {
  const arr = rows as { count: number }[] | undefined;
  return Number(arr?.[0]?.count ?? 0);
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ARCHIVE_GET_ROLES, async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id =
        (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) ||
        url.searchParams.get('id') ||
        undefined;

      if (req.method === 'GET') {
        if (id) {
          const [row] = await db
            .select({
              archive: archives,
              archived_by_name: platformUsers.name,
              archived_by_email: platformUsers.email,
            })
            .from(archives)
            .leftJoin(platformUsers, eq(archives.archived_by, platformUsers.id))
            .where(eq(archives.id, id));
          if (!row) return json(res, 404, { error: 'Archive not found' });
          return json(res, 200, {
            archive: {
              ...row.archive,
              archived_by_name: row.archived_by_name,
              archived_by_email: row.archived_by_email,
            },
          });
        }
        const conditions: SQL[] = [];
        const q = url.searchParams.get('q');
        if (q) {
          const pattern = `%${q}%`;
          const search = or(ilike(archives.name, pattern), ilike(archives.description, pattern));
          if (search) conditions.push(search);
        }
        const type = url.searchParams.get('type');
        if (type === 'election') conditions.push(isNotNull(archives.election_id));
        if (type === 'screening') conditions.push(isNotNull(archives.screening_exercise_id));
        const electionId = url.searchParams.get('election_id');
        if (electionId) conditions.push(eq(archives.election_id, electionId));
        const screeningId = url.searchParams.get('screening_exercise_id');
        if (screeningId) conditions.push(eq(archives.screening_exercise_id, screeningId));
        const rows = await db
          .select({
            id: archives.id,
            election_id: archives.election_id,
            screening_exercise_id: archives.screening_exercise_id,
            name: archives.name,
            description: archives.description,
            retention_until: archives.retention_until,
            archived_by: archives.archived_by,
            archived_at: archives.archived_at,
            archived_by_name: platformUsers.name,
            archived_by_email: platformUsers.email,
          })
          .from(archives)
          .leftJoin(platformUsers, eq(archives.archived_by, platformUsers.id))
          .where(conditions.length ? and(...conditions) : undefined)
          .orderBy(desc(archives.archived_at));
        return json(res, 200, { archives: rows });
      }

      if (user.role !== 'platform_owner') {
        return json(res, 403, { error: 'Forbidden' });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const action = typeof body.action === 'string' ? body.action : '';

        if (action === 'purge_expired' || action === 'purge') {
          const expired = await db
            .select({ id: archives.id })
            .from(archives)
            .where(lt(archives.retention_until, new Date()));
          if (expired.length > 0) {
            await db.delete(archives).where(
              inArray(
                archives.id,
                expired.map((row) => row.id)
              )
            );
          }
          await auditLog({
            actorId: user.id,
            action: 'archives_purged',
            affectedRecord: 'archives',
            metadata: { purged: expired.length, ids: expired.map((row) => row.id) },
          });
          return json(res, 200, { purged: expired.length, ids: expired.map((row) => row.id) });
        }

        const electionId =
          typeof body.election_id === 'string' && body.election_id ? body.election_id : null;
        const screeningId =
          typeof body.screening_exercise_id === 'string' && body.screening_exercise_id
            ? body.screening_exercise_id
            : null;
        if ((electionId && screeningId) || (!electionId && !screeningId)) {
          return json(res, 400, {
            error: 'Provide exactly one of election_id or screening_exercise_id',
          });
        }
        const retentionDays = body.retention_days === undefined ? 365 : Number(body.retention_days);
        if (!Number.isFinite(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
          return json(res, 400, { error: 'retention_days must be between 1 and 3650' });
        }
        const now = new Date();
        const retentionUntil = new Date(now.getTime() + retentionDays * 24 * 60 * 60 * 1000);
        const description =
          typeof body.description === 'string' && body.description.trim()
            ? body.description.trim()
            : null;

        let snapshot: Record<string, unknown>;
        let name =
          typeof body.name === 'string' && body.name.trim()
            ? body.name.trim()
            : `Archive ${now.toISOString().slice(0, 10)}`;

        if (electionId) {
          const [election] = await db.select().from(elections).where(eq(elections.id, electionId));
          if (!election) return json(res, 404, { error: 'Election not found' });
          if (!body.name || !String(body.name).trim()) {
            name = `${election.name} archive ${now.toISOString().slice(0, 10)}`;
          }
          const positionRows = await db
            .select()
            .from(positions)
            .where(eq(positions.election_id, electionId));
          const candidateRows = await db
            .select()
            .from(candidates)
            .where(eq(candidates.election_id, electionId));
          const resultRows = await db
            .select()
            .from(certifiedResults)
            .where(eq(certifiedResults.election_id, electionId));
          const complaintRows = await db
            .select()
            .from(complaints)
            .where(eq(complaints.election_id, electionId));
          const incidentRows = await db
            .select()
            .from(electionIncidents)
            .where(eq(electionIncidents.election_id, electionId));
          const stageRows = await db
            .select()
            .from(electionStages)
            .where(eq(electionStages.election_id, electionId))
            .orderBy(electionStages.order);
          const [setting] = await db
            .select()
            .from(electionSettings)
            .where(eq(electionSettings.election_id, electionId));
          const officerRows = await db
            .select({
              id: electionOfficers.id,
              user_id: electionOfficers.user_id,
              name: platformUsers.name,
              email: platformUsers.email,
              assigned_at: electionOfficers.assigned_at,
            })
            .from(electionOfficers)
            .leftJoin(platformUsers, eq(electionOfficers.user_id, platformUsers.id))
            .where(eq(electionOfficers.election_id, electionId));
          const [tally] = await db
            .select()
            .from(tallySessions)
            .where(eq(tallySessions.election_id, electionId));
          let trustees: unknown[] = [];
          let approvals: unknown[] = [];
          if (tally) {
            trustees = await db
              .select({
                id: trusteeRecords.id,
                trustee_name: trusteeRecords.trustee_name,
                share_index: trusteeRecords.share_index,
                has_submitted: trusteeRecords.has_submitted,
                created_at: trusteeRecords.created_at,
              })
              .from(trusteeRecords)
              .where(eq(trusteeRecords.tally_session_id, tally.id));
            approvals = await db
              .select()
              .from(decryptionApprovals)
              .where(eq(decryptionApprovals.tally_session_id, tally.id));
          }
          const ballotCountRows = await db
            .select({ count: count() })
            .from(encryptedBallots)
            .where(eq(encryptedBallots.election_id, electionId));
          const accreditedRows = await db
            .select({ count: count() })
            .from(voters)
            .where(and(eq(voters.election_id, electionId), eq(voters.is_accredited, true)));

          snapshot = {
            type: 'election',
            archived_at: now.toISOString(),
            election,
            positions: positionRows,
            candidates: candidateRows,
            approved_candidates: candidateRows.filter(
              (c) => c.is_approved && !c.is_withdrawn && !c.is_disqualified
            ),
            certified_results: resultRows,
            complaints: complaintRows,
            incidents: incidentRows,
            stages: stageRows,
            settings: setting ?? null,
            officers: officerRows,
            tally: tally ? { session: tally, trustees, approvals } : null,
            counts: {
              positions: positionRows.length,
              candidates: candidateRows.length,
              ballots_cast: countValue(ballotCountRows),
              accredited_voters: countValue(accreditedRows),
            },
          };
        } else {
          const [exercise] = await db
            .select()
            .from(screeningExercises)
            .where(eq(screeningExercises.id, screeningId!));
          if (!exercise) return json(res, 404, { error: 'Screening exercise not found' });
          if (!body.name || !String(body.name).trim()) {
            name = `${exercise.title} archive ${now.toISOString().slice(0, 10)}`;
          }
          const sections = await db
            .select()
            .from(screeningSections)
            .where(eq(screeningSections.exercise_id, exercise.id))
            .orderBy(screeningSections.order);
          const sectionIds = sections.map((s) => s.id);
          const fields = sectionIds.length
            ? await db
                .select()
                .from(screeningFields)
                .where(inArray(screeningFields.section_id, sectionIds))
                .orderBy(screeningFields.order)
            : [];
          const applicants = await db
            .select()
            .from(screeningApplicants)
            .where(eq(screeningApplicants.exercise_id, exercise.id));
          const applicantIds = applicants.map((a) => a.id);
          const submissions = applicantIds.length
            ? await db
                .select()
                .from(screeningSubmissions)
                .where(inArray(screeningSubmissions.applicant_id, applicantIds))
            : [];
          const submissionIds = submissions.map((s) => s.id);
          const assessments = submissionIds.length
            ? await db
                .select()
                .from(screeningAssessments)
                .where(inArray(screeningAssessments.submission_id, submissionIds))
            : [];
          const assessmentIds = assessments.map((a) => a.id);
          const scores = assessmentIds.length
            ? await db
                .select()
                .from(screeningScores)
                .where(inArray(screeningScores.assessment_id, assessmentIds))
            : [];
          const results = await db
            .select()
            .from(screeningResults)
            .where(eq(screeningResults.exercise_id, exercise.id));
          const approvals = applicantIds.length
            ? await db
                .select()
                .from(screeningApprovals)
                .where(inArray(screeningApprovals.applicant_id, applicantIds))
            : [];
          const officerRows = await db
            .select({
              id: screeningOfficers.id,
              user_id: screeningOfficers.user_id,
              name: platformUsers.name,
              email: platformUsers.email,
              assigned_at: screeningOfficers.assigned_at,
            })
            .from(screeningOfficers)
            .leftJoin(platformUsers, eq(screeningOfficers.user_id, platformUsers.id))
            .where(eq(screeningOfficers.exercise_id, exercise.id));
          const assignments = applicantIds.length
            ? await db
                .select()
                .from(screeningAssignments)
                .where(inArray(screeningAssignments.applicant_id, applicantIds))
            : [];

          snapshot = {
            type: 'screening',
            archived_at: now.toISOString(),
            exercise,
            sections,
            fields,
            applicants,
            submissions,
            assessments,
            scores,
            results,
            approvals,
            officers: officerRows,
            assignments,
            counts: {
              sections: sections.length,
              fields: fields.length,
              applicants: applicants.length,
              submissions: submissions.length,
              assessments: assessments.length,
              scores: scores.length,
              results: results.length,
              approvals: approvals.length,
            },
          };
        }

        const [archive] = await db
          .insert(archives)
          .values({
            election_id: electionId,
            screening_exercise_id: screeningId,
            name,
            description,
            snapshot,
            retention_until: retentionUntil,
            archived_by: user.id,
          })
          .returning();

        if (electionId) {
          await db
            .update(elections)
            .set({ status: 'archived', updated_at: new Date() })
            .where(eq(elections.id, electionId));
        }
        if (screeningId) {
          await db
            .update(screeningExercises)
            .set({ state: 'archived', updated_at: new Date() })
            .where(eq(screeningExercises.id, screeningId));
          await db
            .update(screeningResults)
            .set({ state: 'archived' })
            .where(eq(screeningResults.exercise_id, screeningId));
        }

        await auditLog({
          actorId: user.id,
          action: 'archive_created',
          affectedRecord: 'archives',
          affectedRecordId: archive.id,
          metadata: {
            type: electionId ? 'election' : 'screening',
            election_id: electionId,
            screening_exercise_id: screeningId,
            retention_until: retentionUntil.toISOString(),
            name,
          },
        });
        return json(res, 201, { archive });
      }

      if (req.method === 'DELETE' && id) {
        const [existing] = await db.select().from(archives).where(eq(archives.id, id));
        if (!existing) return json(res, 404, { error: 'Archive not found' });
        await db.delete(archives).where(eq(archives.id, id));
        await auditLog({
          actorId: user.id,
          action: 'archive_deleted',
          affectedRecord: 'archives',
          affectedRecordId: id,
          metadata: { name: existing.name },
        });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
