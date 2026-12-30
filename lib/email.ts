import nodemailer from 'nodemailer';
import { db } from './db';
import { emailTemplates, emailEvents } from '../db/schema';
import { eq } from 'drizzle-orm';
import {
  DEFAULT_EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_TYPES,
  renderEmailTemplate,
  type EmailTemplateType,
} from './email-templates';

const GMAIL_USER = process.env.GMAIL_USER || '';
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || '';
const FROM = process.env.EMAIL_FROM || (GMAIL_USER ? `Electionary <${GMAIL_USER}>` : '');

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: GMAIL_USER,
    pass: GMAIL_APP_PASSWORD,
  },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
});

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(options: EmailOptions) {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    throw new Error('GMAIL_USER and GMAIL_APP_PASSWORD must be set to send email');
  }
  const info = await transporter.sendMail({
    from: FROM,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
  });
  return { id: info.messageId };
}

async function logEmailEvent(params: {
  templateId: string | null;
  recipient: string;
  status: string;
  messageId: string | null;
}) {
  try {
    await db.insert(emailEvents).values({
      template_id: params.templateId,
      recipient: params.recipient,
      status: params.status,
      message_id: params.messageId,
    });
  } catch (err) {
    console.error('Failed to log email event', err);
  }
}

export async function ensureDefaultEmailTemplates() {
  const rows = await db.select({ type: emailTemplates.type }).from(emailTemplates);
  const existingTypes = new Set(rows.map((row) => row.type));
  for (const type of EMAIL_TEMPLATE_TYPES) {
    if (existingTypes.has(type)) continue;
    const def = DEFAULT_EMAIL_TEMPLATES[type];
    await db.insert(emailTemplates).values({
      type: def.type,
      name: def.name,
      subject: def.subject,
      html_body: def.html_body,
      text_body: def.text_body,
    });
  }
}

export async function getTemplateForType(type: EmailTemplateType) {
  try {
    const [row] = await db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.type, type))
      .limit(1);
    if (row) return { template: row, templateId: row.id as string | null };
  } catch (err) {
    console.error('Failed to load email template from database; using default', err);
  }
  const fallback = DEFAULT_EMAIL_TEMPLATES[type];
  return { template: fallback, templateId: null };
}

export async function sendTemplatedEmail(
  type: EmailTemplateType,
  to: string,
  vars: Record<string, string>
) {
  const { template, templateId } = await getTemplateForType(type);
  const subject = renderEmailTemplate(template.subject, vars);
  const html = renderEmailTemplate(template.html_body, vars);
  const text = template.text_body ? renderEmailTemplate(template.text_body, vars) : undefined;
  try {
    const info = await sendEmail({ to, subject, html, text });
    await logEmailEvent({ templateId, recipient: to, status: 'sent', messageId: info.id });
    return info;
  } catch (err) {
    await logEmailEvent({
      templateId,
      recipient: to,
      status: 'failed',
      messageId: err instanceof Error ? err.message.slice(0, 250) : null,
    });
    throw err;
  }
}

export async function sendAccreditationEmail(to: string, electionName: string, link: string) {
  return sendTemplatedEmail('accreditation', to, {
    election_name: electionName,
    link,
    app_name: 'Electionary',
  });
}

export async function sendVotingLinkEmail(to: string, electionName: string, link: string) {
  return sendTemplatedEmail('voting_link', to, {
    election_name: electionName,
    link,
    app_name: 'Electionary',
  });
}

export async function sendMagicLinkEmail(to: string, link: string) {
  return sendTemplatedEmail('magic_link', to, { link, app_name: 'Electionary' });
}

export async function sendOfficerInvitationEmail(to: string, role: string, link: string) {
  return sendTemplatedEmail('officer_invitation', to, {
    role,
    link,
    app_name: 'Electionary',
  });
}
