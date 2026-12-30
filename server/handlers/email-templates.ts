import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { emailTemplates } from '../../db/schema';
import { auditLog } from '../../lib/audit';
import { EMAIL_TEMPLATE_VARIABLES, isEmailTemplateType } from '../../lib/email-templates';
import { ensureDefaultEmailTemplates } from '../../lib/email';
import { eq, asc } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const pathParts = url.pathname.split('/').filter(Boolean);
      const id =
        (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) ||
        url.searchParams.get('id') ||
        undefined;

      if (req.method === 'GET') {
        if (id) {
          const [template] = await db
            .select()
            .from(emailTemplates)
            .where(eq(emailTemplates.id, id));
          if (!template) return json(res, 404, { error: 'Template not found' });
          return json(res, 200, { template });
        }
        await ensureDefaultEmailTemplates();
        const rows = await db
          .select()
          .from(emailTemplates)
          .orderBy(asc(emailTemplates.type), asc(emailTemplates.name));
        return json(res, 200, { templates: rows });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const type = typeof body.type === 'string' ? body.type.trim() : '';
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
        const htmlBody = typeof body.html_body === 'string' ? body.html_body.trim() : '';
        const textBody = typeof body.text_body === 'string' ? body.text_body.trim() : '';
        if (!type || !name || !subject || !htmlBody) {
          return json(res, 400, { error: 'type, name, subject and html_body are required' });
        }
        if (!/^[a-z][a-z0-9_]*$/.test(type)) {
          return json(res, 400, {
            error: 'type must contain lowercase letters, digits and underscores only',
          });
        }
        const [existing] = await db
          .select()
          .from(emailTemplates)
          .where(eq(emailTemplates.type, type));
        if (existing) {
          return json(res, 400, {
            error: `A template with type "${type}" already exists; edit it instead`,
          });
        }
        const [template] = await db
          .insert(emailTemplates)
          .values({ type, name, subject, html_body: htmlBody, text_body: textBody || null })
          .returning();
        await auditLog({
          actorId: user.id,
          action: 'email_template_created',
          affectedRecord: 'email_templates',
          affectedRecordId: template.id,
          metadata: { type: template.type, name: template.name },
        });
        return json(res, 201, { template });
      }

      if (req.method === 'PATCH') {
        const body = await getBody(req);
        const templateId = id || (typeof body.id === 'string' ? body.id : '');
        if (!templateId) return json(res, 400, { error: 'Template id required' });
        const [existing] = await db
          .select()
          .from(emailTemplates)
          .where(eq(emailTemplates.id, templateId));
        if (!existing) return json(res, 404, { error: 'Template not found' });
        const updates: Record<string, unknown> = { updated_at: new Date() };
        if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();
        if (typeof body.subject === 'string' && body.subject.trim()) {
          updates.subject = body.subject.trim();
        }
        if (typeof body.html_body === 'string' && body.html_body.trim()) {
          updates.html_body = body.html_body.trim();
        }
        if (typeof body.text_body === 'string') {
          updates.text_body = body.text_body.trim() || null;
        }
        if (typeof body.type === 'string' && body.type.trim() && body.type.trim() !== existing.type) {
          return json(res, 400, { error: 'Template type cannot be changed' });
        }
        const [template] = await db
          .update(emailTemplates)
          .set(updates)
          .where(eq(emailTemplates.id, templateId))
          .returning();
        await auditLog({
          actorId: user.id,
          action: 'email_template_updated',
          affectedRecord: 'email_templates',
          affectedRecordId: templateId,
          metadata: { type: template.type, fields: Object.keys(updates).filter((k) => k !== 'updated_at') },
        });
        return json(res, 200, { template });
      }

      if (req.method === 'DELETE') {
        if (!id) return json(res, 400, { error: 'Template id required' });
        const [existing] = await db
          .select()
          .from(emailTemplates)
          .where(eq(emailTemplates.id, id));
        if (!existing) return json(res, 404, { error: 'Template not found' });
        await db.delete(emailTemplates).where(eq(emailTemplates.id, id));
        await auditLog({
          actorId: user.id,
          action: 'email_template_deleted',
          affectedRecord: 'email_templates',
          affectedRecordId: id,
          metadata: { type: existing.type, name: existing.name },
        });
        return json(res, 200, { ok: true });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
