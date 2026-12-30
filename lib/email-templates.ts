export type EmailTemplateType =
  | 'magic_link'
  | 'accreditation'
  | 'voting_link'
  | 'officer_invitation';

export const EMAIL_TEMPLATE_TYPES: EmailTemplateType[] = [
  'magic_link',
  'accreditation',
  'voting_link',
  'officer_invitation',
];

export interface EmailTemplateDefinition {
  type: EmailTemplateType;
  name: string;
  subject: string;
  html_body: string;
  text_body: string;
}

const BUTTON_STYLE =
  'background:#0ea5e9;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;';

export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateType, EmailTemplateDefinition> = {
  magic_link: {
    type: 'magic_link',
    name: 'Magic sign-in link',
    subject: 'Your Electionary sign-in link',
    html_body: `
      <h2>Electionary - Sign In</h2>
      <p>Click the link below to sign in to your Electionary account:</p>
      <p><a href="{{link}}" style="${BUTTON_STYLE}">Sign In</a></p>
      <p>This link is single-use and expires shortly.</p>
    `,
    text_body:
      'Click the link below to sign in to your Electionary account:\n{{link}}\n\nThis link is single-use and expires shortly.',
  },
  accreditation: {
    type: 'accreditation',
    name: 'Voter accreditation',
    subject: 'Your accreditation link for {{election_name}}',
    html_body: `
      <h2>Electionary - Voter Accreditation</h2>
      <p>You are invited to complete accreditation for the <strong>{{election_name}}</strong> election.</p>
      <p>Click the link below to verify your details and accredit yourself:</p>
      <p><a href="{{link}}" style="${BUTTON_STYLE}">Complete Accreditation</a></p>
      <p>This link is single-use and expires shortly. Your voting link will be sent separately when voting opens.</p>
    `,
    text_body:
      'You are invited to complete accreditation for the {{election_name}} election.\n{{link}}\n\nThis link is single-use and expires shortly. Your voting link will be sent separately when voting opens.',
  },
  voting_link: {
    type: 'voting_link',
    name: 'Voter voting link',
    subject: 'Your voting link for {{election_name}}',
    html_body: `
      <h2>Electionary - Voting Is Open</h2>
      <p>Voting is now open for the <strong>{{election_name}}</strong> election. Click the link below to access your secret ballot:</p>
      <p><a href="{{link}}" style="${BUTTON_STYLE}">Open Ballot</a></p>
      <p>This voting link is single-use and was sent separately from your accreditation email. Keep it private.</p>
    `,
    text_body:
      'Voting is now open for the {{election_name}} election.\n{{link}}\n\nThis voting link is single-use and was sent separately from your accreditation email. Keep it private.',
  },
  officer_invitation: {
    type: 'officer_invitation',
    name: 'Officer invitation',
    subject: "You've been invited as a {{role}} on Electionary",
    html_body: `
      <h2>Electionary - Officer Invitation</h2>
      <p>You have been invited to serve as a <strong>{{role}}</strong>.</p>
      <p>Click the link below to activate your account:</p>
      <p><a href="{{link}}" style="${BUTTON_STYLE}">Activate Account</a></p>
      <p>This link is single-use and expires shortly.</p>
    `,
    text_body:
      'You have been invited to serve as a {{role}}.\n{{link}}\n\nThis link is single-use and expires shortly.',
  },
};

export const EMAIL_TEMPLATE_VARIABLES: Record<EmailTemplateType, string[]> = {
  magic_link: ['link', 'app_name'],
  accreditation: ['election_name', 'link', 'app_name'],
  voting_link: ['election_name', 'link', 'app_name'],
  officer_invitation: ['role', 'link', 'app_name'],
};

export function renderEmailTemplate(input: string, vars: Record<string, string>): string {
  return String(input || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) =>
    key in vars ? String(vars[key]) : ''
  );
}

export function isEmailTemplateType(value: string): value is EmailTemplateType {
  return (EMAIL_TEMPLATE_TYPES as string[]).includes(value);
}
