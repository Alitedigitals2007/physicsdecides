import { db } from './db';
import { auditLogs } from '@db/schema';

export interface AuditLogInput {
  actorId?: string;
  action: string;
  affectedRecord: string;
  affectedRecordId?: string;
  reason?: string;
  approvalReference?: string;
  metadata?: Record<string, unknown>;
}

export async function auditLog(input: AuditLogInput) {
  try {
    await db.insert(auditLogs).values({
      actor_id: input.actorId,
      action: input.action,
      affected_record: input.affectedRecord,
      affected_record_id: input.affectedRecordId,
      reason: input.reason,
      approval_reference: input.approvalReference,
      metadata: input.metadata,
    });
  } catch (err) {
    console.error('Audit log write failed:', err);
  }
}

export function withAudit(
  actorId: string | undefined,
  action: string,
  affectedRecord: string,
  affectedRecordId?: string,
  reason?: string,
  approvalReference?: string,
  metadata?: Record<string, unknown>
) {
  return async (fn: () => Promise<unknown>) => {
    const result = await fn();
    await auditLog({
      actorId,
      action,
      affectedRecord,
      affectedRecordId,
      reason,
      approvalReference,
      metadata,
    });
    return result;
  };
}
