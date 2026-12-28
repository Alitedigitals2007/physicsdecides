import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { imports, voters, candidates, screeningApplicants } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { eq, and, desc } from 'drizzle-orm';

interface Row {
  [key: string]: string | undefined;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateVoterRow(row: Row): string[] {
  const errors: string[] = [];
  if (!row.full_name?.trim()) errors.push('full_name is required');
  if (!row.email?.trim()) errors.push('email is required');
  else if (!EMAIL_RE.test(row.email.trim())) errors.push('invalid email');
  if (!row.departmental_identifier?.trim()) errors.push('departmental_identifier is required');
  return errors;
}

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner', 'election_officer', 'screening_officer'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id = (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) || url.searchParams.get('id') || undefined;

      if (req.method === 'GET') {
        if (id) {
          const [imp] = await db.select().from(imports).where(eq(imports.id, id));
          if (!imp) return json(res, 404, { error: 'Import not found' });
          return json(res, 200, { import: imp });
        }
        const list = await db.select().from(imports).orderBy(desc(imports.created_at));
        return json(res, 200, { imports: list });
      }

      if (req.method === 'POST') {
        const body = await getBody<{
          type: string;
          rows: Row[];
          dryRun?: boolean;
          file_name?: string;
          election_id?: string;
          exercise_id?: string;
        }>(req);
        const { type, rows, dryRun } = body;
        if (!type || !Array.isArray(rows)) {
          return json(res, 400, { error: 'type and rows are required' });
        }

        const accepted: Row[] = [];
        const rejected: Array<{ row: number; data: Row; errors: string[] }> = [];
        const warnings: Array<{ row: number; message: string }> = [];

        if (type === 'voters') {
          if (!body.election_id) return json(res, 400, { error: 'election_id required for voters import' });
          const existing = await db
            .select({ email: voters.email, identifier: voters.departmental_identifier })
            .from(voters)
            .where(eq(voters.election_id, body.election_id));
          const seenEmails = new Set(existing.map((e) => e.email.toLowerCase()));
          const seenIds = new Set(existing.map((e) => e.identifier.toLowerCase()));
          const batchEmails = new Set<string>();
          const batchIds = new Set<string>();

          rows.forEach((row, index) => {
            const errors = validateVoterRow(row);
            const email = row.email?.trim().toLowerCase() ?? '';
            const identifier = row.departmental_identifier?.trim().toLowerCase() ?? '';
            if (email && (seenEmails.has(email) || batchEmails.has(email))) {
              errors.push('duplicate email');
            }
            if (identifier && (seenIds.has(identifier) || batchIds.has(identifier))) {
              errors.push('duplicate departmental_identifier');
            }
            if (errors.length) {
              rejected.push({ row: index + 1, data: row, errors });
              return;
            }
            batchEmails.add(email);
            batchIds.add(identifier);
            accepted.push(row);
          });

          if (!dryRun && accepted.length) {
            await db.insert(voters).values(
              accepted.map((row) => ({
                election_id: body.election_id!,
                full_name: row.full_name!.trim(),
                email: row.email!.trim(),
                departmental_identifier: row.departmental_identifier!.trim(),
                level: row.level?.trim() || null,
                class_group: row.class_group?.trim() || null,
              }))
            );
          }
        } else if (type === 'candidates') {
          if (!body.election_id) return json(res, 400, { error: 'election_id required for candidates import' });
          rows.forEach((row, index) => {
            const errors: string[] = [];
            if (!row.full_name?.trim()) errors.push('full_name is required');
            if (row.email && !EMAIL_RE.test(row.email.trim())) errors.push('invalid email');
            if (errors.length) rejected.push({ row: index + 1, data: row, errors });
            else accepted.push(row);
          });
          if (!dryRun && accepted.length) {
            await db.insert(candidates).values(
              accepted.map((row) => ({
                election_id: body.election_id!,
                full_name: row.full_name!.trim(),
                email: row.email?.trim() || null,
                position_id: row.position_id?.trim() || null,
                departmental_identifier: row.departmental_identifier?.trim() || null,
              }))
            );
          }
        } else if (type === 'screening_applicants') {
          if (!body.exercise_id) return json(res, 400, { error: 'exercise_id required for screening_applicants import' });
          rows.forEach((row, index) => {
            const errors: string[] = [];
            if (!row.full_name?.trim()) errors.push('full_name is required');
            if (!row.email?.trim()) errors.push('email is required');
            else if (!EMAIL_RE.test(row.email.trim())) errors.push('invalid email');
            if (errors.length) rejected.push({ row: index + 1, data: row, errors });
            else accepted.push(row);
          });
          if (!dryRun && accepted.length) {
            await db.insert(screeningApplicants).values(
              accepted.map((row) => ({
                exercise_id: body.exercise_id!,
                full_name: row.full_name!.trim(),
                email: row.email!.trim(),
                departmental_identifier: row.departmental_identifier?.trim() || null,
              }))
            );
          }
        } else if (type === 'officers') {
          rows.forEach((row, index) => {
            const errors: string[] = [];
            if (!row.email?.trim() || !EMAIL_RE.test(row.email.trim())) errors.push('valid email is required');
            if (!['election_officer', 'screening_officer'].includes(row.role?.trim() ?? '')) {
              errors.push('role must be election_officer or screening_officer');
            }
            if (errors.length) rejected.push({ row: index + 1, data: row, errors });
            else accepted.push(row);
          });
        } else {
          return json(res, 400, { error: `Unsupported import type: ${type}` });
        }

        const summary = {
          type,
          total: rows.length,
          accepted: accepted.length,
          rejected: rejected.length,
          warnings: warnings.length,
          dryRun: !!dryRun,
          acceptedRows: accepted,
          rejectedRows: rejected,
          warningsList: warnings,
        };

        const [imp] = await db
          .insert(imports)
          .values({
            user_id: user.id,
            type,
            status: dryRun ? 'pending' : 'completed',
            file_name: body.file_name || `${type}.csv`,
            summary,
            completed_at: dryRun ? null : new Date(),
          })
          .returning();

        await auditLog({
          actorId: user.id,
          action: dryRun ? 'import_dry_run' : 'import_completed',
          affectedRecord: 'imports',
          affectedRecordId: imp.id,
          metadata: { type, total: rows.length, accepted: accepted.length, rejected: rejected.length },
        });

        return json(res, 200, { import: imp, summary });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
