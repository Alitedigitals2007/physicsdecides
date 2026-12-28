import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError } from '../lib/response';
import { auditLogs, platformUsers } from '../../db/schema';
import { and, desc, eq, gte, lte, ilike, or, type SQL } from 'drizzle-orm';
import { sendCsv, sendXlsx } from '../lib/csv';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner'], async () => {
      if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const q = (url.searchParams.get('q') || '').trim();
      const action = (url.searchParams.get('action') || '').trim();
      const affectedRecord = (url.searchParams.get('affected_record') || '').trim();
      const actorId = (url.searchParams.get('actor_id') || '').trim();
      const from = (url.searchParams.get('from') || '').trim();
      const to = (url.searchParams.get('to') || '').trim();
      const format = url.searchParams.get('format') || 'json';
      const rawLimit = parseInt(url.searchParams.get('limit') || '100', 10);
      const maxLimit = format === 'csv' || format === 'xlsx' || format === 'excel' ? 10000 : 1000;
      const limit = Math.min(Math.max(Number.isNaN(rawLimit) ? 100 : rawLimit, 1), maxLimit);
      const rawOffset = parseInt(url.searchParams.get('offset') || '0', 10);
      const offset = Math.max(Number.isNaN(rawOffset) ? 0 : rawOffset, 0);

      const conditions: SQL[] = [];
      if (action) conditions.push(eq(auditLogs.action, action));
      if (affectedRecord) conditions.push(eq(auditLogs.affected_record, affectedRecord));
      if (actorId) conditions.push(eq(auditLogs.actor_id, actorId));
      if (q) {
        const like = `%${q}%`;
        const search = or(
          ilike(auditLogs.action, like),
          ilike(auditLogs.affected_record, like),
          ilike(auditLogs.affected_record_id, like),
          ilike(auditLogs.reason, like)
        );
        if (search) conditions.push(search);
      }
      if (from) {
        const d = new Date(from);
        if (!Number.isNaN(d.getTime())) conditions.push(gte(auditLogs.timestamp, d));
      }
      if (to) {
        const d = new Date(to);
        if (!Number.isNaN(d.getTime())) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(to)) d.setHours(23, 59, 59, 999);
          conditions.push(lte(auditLogs.timestamp, d));
        }
      }
      const where = conditions.length ? and(...conditions) : undefined;

      const rows = await db
        .select({
          log: auditLogs,
          actor_name: platformUsers.name,
          actor_email: platformUsers.email,
        })
        .from(auditLogs)
        .leftJoin(platformUsers, eq(auditLogs.actor_id, platformUsers.id))
        .where(where)
        .orderBy(desc(auditLogs.timestamp))
        .limit(limit)
        .offset(offset);

      const logs = rows.map((r) => ({
        ...r.log,
        actor_name: r.actor_name,
        actor_email: r.actor_email,
      }));

      if (format === 'csv' || format === 'xlsx' || format === 'excel') {
        const columns = [
          { key: 'timestamp', label: 'Timestamp' },
          { key: 'actor_name', label: 'Actor' },
          { key: 'actor_email', label: 'Actor Email' },
          { key: 'action', label: 'Action' },
          { key: 'affected_record', label: 'Affected Record' },
          { key: 'affected_record_id', label: 'Affected Record ID' },
          { key: 'reason', label: 'Reason' },
          { key: 'approval_reference', label: 'Approval Reference' },
          { key: 'metadata', label: 'Metadata' },
        ];
        const date = new Date().toISOString().slice(0, 10);
        if (format === 'csv') {
          return sendCsv(
            res,
            `audit-logs-${date}.csv`,
            columns,
            logs as unknown as Record<string, unknown>[]
          );
        }
        return sendXlsx(
          res,
          `audit-logs-${date}.xlsx`,
          columns,
          logs as unknown as Record<string, unknown>[],
          'Audit Logs'
        );
      }

      return json(res, 200, { logs, limit, offset });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
