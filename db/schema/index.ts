import { pgTable, uuid, text, timestamp, integer, boolean, jsonb, pgEnum, serial, decimal } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// ===== Enums =====
export const userRoleEnum = pgEnum('user_role', ['platform_owner', 'election_officer', 'screening_officer']);
export const electionStatusEnum = pgEnum('election_status', ['draft', 'registration', 'nomination', 'screening', 'campaign', 'accreditation', 'voting', 'tally', 'verification', 'certified', 'archived']);
export const votingMethodEnum = pgEnum('voting_method', ['first_past_the_post', 'single_transferable_vote', 'approval', 'ranked_choice']);
export const accreditationStatusEnum = pgEnum('accreditation_status', ['pending', 'verified', 'used', 'expired', 'revoked']);
export const screeningResultStateEnum = pgEnum('screening_result_state', ['draft', 'under_review', 'approved', 'published', 'archived']);
export const resultStateEnum = pgEnum('result_state', ['not_available', 'tally_pending', 'preliminary', 'under_verification', 'under_review', 'certified', 'officially_declared']);
export const importStatusEnum = pgEnum('import_status', ['pending', 'processing', 'completed', 'failed']);

// ===== Platform / Department =====
export const departmentSettings = pgTable('department_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().default('Physics Department'),
  description: text('description'),
  email: text('email'),
  logo_url: text('logo_url'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const platformUsers = pgTable('platform_users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  password_hash: text('password_hash'),
  role: userRoleEnum('role').notNull().default('platform_owner'),
  is_active: boolean('is_active').default(true).notNull(),
  mfa_enabled: boolean('mfa_enabled').default(false).notNull(),
  mfa_secret: text('mfa_secret'),
  email_verified: boolean('email_verified').default(false).notNull(),
  last_login_at: timestamp('last_login_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const roles = pgTable('roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const permissions = pgTable('permissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const userRoles = pgTable('user_roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  role_id: uuid('role_id').notNull().references(() => roles.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const officerAssignments = pgTable('officer_assignments', {
  id: uuid('id').defaultRandom().primaryKey(),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  election_id: uuid('election_id').references(() => elections.id, { onDelete: 'cascade' }),
  screening_exercise_id: uuid('screening_exercise_id').references(() => screeningExercises.id, { onDelete: 'cascade' }),
  role: userRoleEnum('role').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const magicLinkTokens = pgTable('magic_link_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  token_hash: text('token_hash').notNull().unique(),
  expires_at: timestamp('expires_at').notNull(),
  used_at: timestamp('used_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const officerInvitations = pgTable('officer_invitations', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull(),
  role: userRoleEnum('role').notNull(),
  election_id: uuid('election_id').references(() => elections.id, { onDelete: 'cascade' }),
  screening_exercise_id: uuid('screening_exercise_id').references(() => screeningExercises.id, { onDelete: 'cascade' }),
  token_hash: text('token_hash').notNull().unique(),
  expires_at: timestamp('expires_at').notNull(),
  used_at: timestamp('used_at'),
  invited_by: uuid('invited_by').notNull().references(() => platformUsers.id),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

// ===== Elections =====
export const elections = pgTable('elections', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  session: text('session').notNull(),
  description: text('description'),
  status: electionStatusEnum('status').notNull().default('draft'),
  starts_at: timestamp('starts_at'),
  ends_at: timestamp('ends_at'),
  voting_method: votingMethodEnum('voting_method').notNull().default('first_past_the_post'),
  max_selections: integer('max_selections').default(1),
  allow_abstention: boolean('allow_abstention').default(false).notNull(),
  screening_enabled: boolean('screening_enabled').default(false).notNull(),
  is_public: boolean('is_public').default(false).notNull(),
  branding: jsonb('branding').$type<{ primary_color?: string; logo_url?: string }>(),
  settings: jsonb('settings').$type<Record<string, unknown>>(),
  ballot_public_key: text('ballot_public_key'),
  created_by: uuid('created_by').notNull().references(() => platformUsers.id),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const electionStages = pgTable('election_stages', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  order: integer('order').notNull(),
  starts_at: timestamp('starts_at'),
  ends_at: timestamp('ends_at'),
  is_active: boolean('is_active').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const electionSettings = pgTable('election_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().unique().references(() => elections.id, { onDelete: 'cascade' }),
  require_approval_for_changes: boolean('require_approval_for_changes').default(true).notNull(),
  publish_results: boolean('publish_results').default(false).notNull(),
  result_publication_date: timestamp('result_publication_date'),
  tie_resolution: text('tie_resolution').default('random').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

// ===== Positions =====
export const positions = pgTable('positions', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  seats: integer('seats').notNull().default(1),
  voting_method: votingMethodEnum('voting_method').notNull().default('first_past_the_post'),
  max_selections: integer('max_selections').default(1),
  allow_abstention: boolean('allow_abstention').default(false).notNull(),
  display_order: integer('display_order').default(0).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// ===== Candidates =====
export const candidates = pgTable('candidates', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  position_id: uuid('position_id').references(() => positions.id, { onDelete: 'set null' }),
  full_name: text('full_name').notNull(),
  email: text('email'),
  departmental_identifier: text('departmental_identifier'),
  biography: text('biography'),
  manifesto: text('manifesto'),
  photo_url: text('photo_url'),
  document_urls: jsonb('document_urls').$type<string[]>().default([]),
  nomination_details: text('nomination_details'),
  screening_status: text('screening_status'),
  is_approved: boolean('is_approved').default(false).notNull(),
  is_withdrawn: boolean('is_withdrawn').default(false).notNull(),
  is_disqualified: boolean('is_disqualified').default(false).notNull(),
  display_order: integer('display_order').default(0).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const candidateDocuments = pgTable('candidate_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  candidate_id: uuid('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  file_name: text('file_name').notNull(),
  file_url: text('file_url').notNull(),
  file_type: text('file_type').notNull(),
  uploaded_at: timestamp('uploaded_at').defaultNow().notNull(),
});

// ===== Voters =====
export const voters = pgTable('voters', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  full_name: text('full_name').notNull(),
  email: text('email').notNull(),
  departmental_identifier: text('departmental_identifier').notNull(),
  level: text('level'),
  class_group: text('class_group'),
  eligibility_status: text('eligibility_status').default('eligible').notNull(),
  is_accredited: boolean('is_accredited').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const voterEligibility = pgTable('voter_eligibility', {
  id: uuid('id').defaultRandom().primaryKey(),
  voter_id: uuid('voter_id').notNull().unique().references(() => voters.id, { onDelete: 'cascade' }),
  is_eligible: boolean('is_eligible').default(true).notNull(),
  reason: text('reason'),
  checked_at: timestamp('checked_at').defaultNow().notNull(),
  checked_by: uuid('checked_by').references(() => platformUsers.id),
});

// ===== Accreditation / Secret Voting =====
export const accreditationCredentials = pgTable('accreditation_credentials', {
  id: uuid('id').defaultRandom().primaryKey(),
  voter_id: uuid('voter_id').notNull().references(() => voters.id, { onDelete: 'cascade' }),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  status: accreditationStatusEnum('status').notNull().default('pending'),
  expires_at: timestamp('expires_at').notNull(),
  used_at: timestamp('used_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const spentCredentials = pgTable('spent_credentials', {
  id: uuid('id').defaultRandom().primaryKey(),
  credential_id: uuid('credential_id').notNull().references(() => accreditationCredentials.id, { onDelete: 'cascade' }),
  used_at: timestamp('used_at').defaultNow().notNull(),
  ip_address: text('ip_address'),
  user_agent: text('user_agent'),
});

export const anonymousVotingCredentials = pgTable('anonymous_voting_credentials', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  credential_hash: text('credential_hash').notNull().unique(),
  is_used: boolean('is_used').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const encryptedBallots = pgTable('encrypted_ballots', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  position_id: uuid('position_id').references(() => positions.id, { onDelete: 'set null' }),
  ciphertext: text('ciphertext').notNull(),
  iv: text('iv').notNull(),
  auth_tag: text('auth_tag').notNull(),
  ephemeral_public_key: text('ephemeral_public_key'),
  verification_record_id: uuid('verification_record_id'),
  received_at: timestamp('received_at').defaultNow().notNull(),
});

export const ballotVerificationRecords = pgTable('ballot_verification_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  ballot_id: uuid('ballot_id').notNull().unique().references(() => encryptedBallots.id, { onDelete: 'cascade' }),
  is_valid: boolean('is_valid').notNull(),
  receipt_hash: text('receipt_hash').unique(),
  verified_at: timestamp('verified_at').defaultNow().notNull(),
});

export const tallySessions = pgTable('tally_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().unique().references(() => elections.id, { onDelete: 'cascade' }),
  status: text('status').default('pending').notNull(),
  threshold: integer('threshold'),
  closed_at: timestamp('closed_at'),
  decrypted_at: timestamp('decrypted_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const trusteeRecords = pgTable('trustee_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  tally_session_id: uuid('tally_session_id').notNull().references(() => tallySessions.id, { onDelete: 'cascade' }),
  trustee_name: text('trustee_name').notNull(),
  key_share: text('key_share').notNull(),
  share_index: integer('share_index'),
  submitted_share: text('submitted_share'),
  has_submitted: boolean('has_submitted').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const decryptionApprovals = pgTable('decryption_approvals', {
  id: uuid('id').defaultRandom().primaryKey(),
  tally_session_id: uuid('tally_session_id').notNull().references(() => tallySessions.id, { onDelete: 'cascade' }),
  approver_id: uuid('approver_id').notNull().references(() => platformUsers.id),
  approved_at: timestamp('approved_at').defaultNow().notNull(),
});

export const certifiedResults = pgTable('certified_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  position_id: uuid('position_id').references(() => positions.id, { onDelete: 'set null' }),
  candidate_id: uuid('candidate_id').references(() => candidates.id, { onDelete: 'set null' }),
  total_votes: integer('total_votes').default(0).notNull(),
  percentage: decimal('percentage', { precision: 5, scale: 2 }).default('0').notNull(),
  state: resultStateEnum('state').notNull().default('not_available'),
  certified_by: uuid('certified_by').references(() => platformUsers.id),
  certified_at: timestamp('certified_at'),
  published_at: timestamp('published_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

// ===== Election Officers / Incidents =====
export const electionOfficers = pgTable('election_officers', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  assigned_at: timestamp('assigned_at').defaultNow().notNull(),
  assigned_by: uuid('assigned_by').notNull().references(() => platformUsers.id),
});

export const electionIncidents = pgTable('election_incidents', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').notNull().references(() => elections.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull(),
  reported_by: uuid('reported_by').notNull().references(() => platformUsers.id),
  status: text('status').default('open').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  resolved_at: timestamp('resolved_at'),
});

// ===== Screening Centre =====
export const screeningExercises = pgTable('screening_exercises', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').references(() => elections.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description'),
  instructions: text('instructions'),
  starts_at: timestamp('starts_at'),
  ends_at: timestamp('ends_at'),
  state: screeningResultStateEnum('state').notNull().default('draft'),
  scoring_config: jsonb('scoring_config').$type<Record<string, unknown>>(),
  pass_mark: decimal('pass_mark', { precision: 5, scale: 2 }).default('0').notNull(),
  created_by: uuid('created_by').notNull().references(() => platformUsers.id),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const screeningTemplates = pgTable('screening_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  is_reusable: boolean('is_reusable').default(true).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const screeningSections = pgTable('screening_sections', {
  id: uuid('id').defaultRandom().primaryKey(),
  template_id: uuid('template_id').references(() => screeningTemplates.id, { onDelete: 'set null' }),
  exercise_id: uuid('exercise_id').references(() => screeningExercises.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  order: integer('order').default(0).notNull(),
});

export const screeningFields = pgTable('screening_fields', {
  id: uuid('id').defaultRandom().primaryKey(),
  section_id: uuid('section_id').notNull().references(() => screeningSections.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  type: text('type').notNull(),
  required: boolean('required').default(false).notNull(),
  options: jsonb('options').$type<string[]>().default([]),
  scoring_criteria: jsonb('scoring_criteria').$type<Record<string, unknown>>(),
  max_score: decimal('max_score', { precision: 5, scale: 2 }),
  order: integer('order').default(0).notNull(),
});

export const screeningApplicants = pgTable('screening_applicants', {
  id: uuid('id').defaultRandom().primaryKey(),
  exercise_id: uuid('exercise_id').notNull().references(() => screeningExercises.id, { onDelete: 'cascade' }),
  full_name: text('full_name').notNull(),
  email: text('email').notNull(),
  departmental_identifier: text('departmental_identifier'),
  submission_data: jsonb('submission_data').$type<Record<string, unknown>>(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const screeningOfficers = pgTable('screening_officers', {
  id: uuid('id').defaultRandom().primaryKey(),
  exercise_id: uuid('exercise_id').notNull().references(() => screeningExercises.id, { onDelete: 'cascade' }),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  assigned_at: timestamp('assigned_at').defaultNow().notNull(),
  assigned_by: uuid('assigned_by').notNull().references(() => platformUsers.id),
});

export const screeningAssignments = pgTable('screening_assignments', {
  id: uuid('id').defaultRandom().primaryKey(),
  applicant_id: uuid('applicant_id').notNull().references(() => screeningApplicants.id, { onDelete: 'cascade' }),
  officer_id: uuid('officer_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  assigned_at: timestamp('assigned_at').defaultNow().notNull(),
});

export const screeningSubmissions = pgTable('screening_submissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  applicant_id: uuid('applicant_id').notNull().references(() => screeningApplicants.id, { onDelete: 'cascade' }),
  submitted_at: timestamp('submitted_at').defaultNow().notNull(),
  submission_data: jsonb('submission_data').$type<Record<string, unknown>>(),
});

export const screeningAssessments = pgTable('screening_assessments', {
  id: uuid('id').defaultRandom().primaryKey(),
  submission_id: uuid('submission_id').notNull().references(() => screeningSubmissions.id, { onDelete: 'cascade' }),
  officer_id: uuid('officer_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  is_draft: boolean('is_draft').default(true).notNull(),
  submitted_at: timestamp('submitted_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const screeningScores = pgTable('screening_scores', {
  id: uuid('id').defaultRandom().primaryKey(),
  assessment_id: uuid('assessment_id').notNull().references(() => screeningAssessments.id, { onDelete: 'cascade' }),
  field_id: uuid('field_id').notNull().references(() => screeningFields.id, { onDelete: 'cascade' }),
  score: decimal('score', { precision: 5, scale: 2 }).notNull(),
  comment: text('comment'),
});

export const screeningApprovals = pgTable('screening_approvals', {
  id: uuid('id').defaultRandom().primaryKey(),
  applicant_id: uuid('applicant_id').notNull().references(() => screeningApplicants.id, { onDelete: 'cascade' }),
  approver_id: uuid('approver_id').notNull().references(() => platformUsers.id),
  state: screeningResultStateEnum('state').notNull().default('draft'),
  approved_at: timestamp('approved_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const screeningResults = pgTable('screening_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  applicant_id: uuid('applicant_id').notNull().unique().references(() => screeningApplicants.id, { onDelete: 'cascade' }),
  exercise_id: uuid('exercise_id').notNull().references(() => screeningExercises.id, { onDelete: 'cascade' }),
  total_score: decimal('total_score', { precision: 5, scale: 2 }).default('0').notNull(),
  state: screeningResultStateEnum('state').notNull().default('draft'),
  published_at: timestamp('published_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

// ===== Supporting =====
export const emailTemplates = pgTable('email_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  subject: text('subject').notNull(),
  html_body: text('html_body').notNull(),
  text_body: text('text_body'),
  type: text('type').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const emailEvents = pgTable('email_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  template_id: uuid('template_id').references(() => emailTemplates.id, { onDelete: 'set null' }),
  recipient: text('recipient').notNull(),
  status: text('status').notNull(),
  message_id: text('message_id'),
  sent_at: timestamp('sent_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull(),
  is_read: boolean('is_read').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const complaints = pgTable('complaints', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').references(() => elections.id, { onDelete: 'set null' }),
  screening_exercise_id: uuid('screening_exercise_id').references(() => screeningExercises.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  submitted_by: uuid('submitted_by').references(() => platformUsers.id),
  status: text('status').default('open').notNull(),
  decision: text('decision'),
  decision_reason: text('decision_reason'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  resolved_at: timestamp('resolved_at'),
});

// ===== Complaint managers (who manages complaints/appeals for an election) =====
export const complaint_managers = pgTable('complaint_managers', {
  id: uuid('id').defaultRandom().primaryKey(),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'cascade' }),
  election_id: uuid('election_id').references(() => elections.id, { onDelete: 'set null' }),
  assigned_by: uuid('assigned_by').notNull().references(() => platformUsers.id),
  assigned_at: timestamp('assigned_at').defaultNow().notNull(),
});

export const appeals = pgTable('appeals', {
  id: uuid('id').defaultRandom().primaryKey(),
  complaint_id: uuid('complaint_id').notNull().references(() => complaints.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull(),
  status: text('status').default('open').notNull(),
  decision: text('decision'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  resolved_at: timestamp('resolved_at'),
});

export const documents = pgTable('documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  file_url: text('file_url').notNull(),
  file_type: text('file_type').notNull(),
  uploaded_by: uuid('uploaded_by').references(() => platformUsers.id),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actor_id: uuid('actor_id').references(() => platformUsers.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  affected_record: text('affected_record').notNull(),
  affected_record_id: text('affected_record_id'),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
  reason: text('reason'),
  approval_reference: text('approval_reference'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
});

export const imports = pgTable('imports', {
  id: uuid('id').defaultRandom().primaryKey(),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'set null' }),
  type: text('type').notNull(),
  status: importStatusEnum('status').notNull().default('pending'),
  file_name: text('file_name').notNull(),
  summary: jsonb('summary').$type<Record<string, unknown>>(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  completed_at: timestamp('completed_at'),
});

export const dataExports = pgTable('exports', {
  id: uuid('id').defaultRandom().primaryKey(),
  user_id: uuid('user_id').notNull().references(() => platformUsers.id, { onDelete: 'set null' }),
  type: text('type').notNull(),
  file_url: text('file_url'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const archives = pgTable('archives', {
  id: uuid('id').defaultRandom().primaryKey(),
  election_id: uuid('election_id').references(() => elections.id, { onDelete: 'set null' }),
  screening_exercise_id: uuid('screening_exercise_id').references(() => screeningExercises.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  description: text('description'),
  snapshot: jsonb('snapshot').$type<Record<string, unknown>>(),
  retention_until: timestamp('retention_until'),
  archived_by: uuid('archived_by').references(() => platformUsers.id, { onDelete: 'set null' }),
  archived_at: timestamp('archived_at').defaultNow().notNull(),
});

// ===== Relations =====
export const platformUsersRelations = relations(platformUsers, ({ many }) => ({
  userRoles: many(userRoles),
  officerAssignments: many(officerAssignments),
  electionsCreated: many(elections),
  electionOfficerAssignments: many(electionOfficers),
  screeningOfficerAssignments: many(screeningOfficers),
  screeningAssignments: many(screeningAssignments),
  screeningAssessments: many(screeningAssessments),
  decryptionApprovals: many(decryptionApprovals),
  certifiedResults: many(certifiedResults),
  complaints: many(complaints),
  appeals: many(appeals),
  auditLogs: many(auditLogs),
  imports: many(imports),
  exports: many(dataExports),
}));

export const electionsRelations = relations(elections, ({ many, one }) => ({
  stages: many(electionStages),
  settings: many(electionSettings),
  positions: many(positions),
  candidates: many(candidates),
  voters: many(voters),
  credentials: many(accreditationCredentials),
  anonymousCredentials: many(anonymousVotingCredentials),
  ballots: many(encryptedBallots),
  tallySessions: many(tallySessions),
  incidents: many(electionIncidents),
  officerAssignments: many(electionOfficers),
  screeningExercises: many(screeningExercises),
  complaints: many(complaints),
  archives: many(archives),
  createdBy: one(platformUsers, { fields: [elections.created_by], references: [platformUsers.id] }),
}));

export const positionsRelations = relations(positions, ({ one, many }) => ({
  election: one(elections, { fields: [positions.election_id], references: [elections.id] }),
  candidates: many(candidates),
}));

export const candidatesRelations = relations(candidates, ({ one, many }) => ({
  election: one(elections, { fields: [candidates.election_id], references: [elections.id] }),
  position: one(positions, { fields: [candidates.position_id], references: [positions.id] }),
  documents: many(candidateDocuments),
}));

export const votersRelations = relations(voters, ({ one, many }) => ({
  election: one(elections, { fields: [voters.election_id], references: [elections.id] }),
  eligibility: many(voterEligibility),
  credentials: many(accreditationCredentials),
}));

export const accreditationCredentialsRelations = relations(accreditationCredentials, ({ one, many }) => ({
  voter: one(voters, { fields: [accreditationCredentials.voter_id], references: [voters.id] }),
  election: one(elections, { fields: [accreditationCredentials.election_id], references: [elections.id] }),
  spent: many(spentCredentials),
}));

export const encryptedBallotsRelations = relations(encryptedBallots, ({ one }) => ({
  election: one(elections, { fields: [encryptedBallots.election_id], references: [elections.id] }),
  position: one(positions, { fields: [encryptedBallots.position_id], references: [positions.id] }),
  verification: one(ballotVerificationRecords, { fields: [encryptedBallots.verification_record_id], references: [ballotVerificationRecords.id] }),
}));

export const screeningExercisesRelations = relations(screeningExercises, ({ many, one }) => ({
  election: one(elections, { fields: [screeningExercises.election_id], references: [elections.id] }),
  sections: many(screeningSections),
  applicants: many(screeningApplicants),
  officerAssignments: many(screeningOfficers),
  results: many(screeningResults),
  createdBy: one(platformUsers, { fields: [screeningExercises.created_by], references: [platformUsers.id] }),
}));

export const screeningApplicantsRelations = relations(screeningApplicants, ({ one, many }) => ({
  exercise: one(screeningExercises, { fields: [screeningApplicants.exercise_id], references: [screeningExercises.id] }),
  submissions: many(screeningSubmissions),
  assignments: many(screeningAssignments),
  approvals: many(screeningApprovals),
  result: many(screeningResults),
}));

export const screeningOfficersRelations = relations(screeningOfficers, ({ one }) => ({
  exercise: one(screeningExercises, { fields: [screeningOfficers.exercise_id], references: [screeningExercises.id] }),
  user: one(platformUsers, { fields: [screeningOfficers.user_id], references: [platformUsers.id] }),
}));

export const certifiedResultsRelations = relations(certifiedResults, ({ one }) => ({
  election: one(elections, { fields: [certifiedResults.election_id], references: [elections.id] }),
  position: one(positions, { fields: [certifiedResults.position_id], references: [positions.id] }),
  candidate: one(candidates, { fields: [certifiedResults.candidate_id], references: [candidates.id] }),
}));
