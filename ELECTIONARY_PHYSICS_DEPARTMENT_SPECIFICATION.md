# ELECTIONARY
## Physics Department Election and Screening Management System
### Product Requirements and Feature Specification

**Organisation:** Physics Department  
**Deployment:** Vercel  
**Database:** Neon PostgreSQL  
**Status:** Fresh-build product specification

---

## 1. Product Overview

Electionary is an election and screening management system built specifically for the Physics Department. The Platform Owner centrally creates and manages multiple departmental elections and screening exercises. Election Officers and Screening Officers receive restricted workspaces. Voters use secure accreditation and voting pages without personal dashboards. Candidates are managed administratively and do not need personal dashboards.

Core principles:
- Central administration by the Platform Owner.
- Multiple independent elections for the Physics Department.
- Optional election-linked screening and independent screening exercises.
- Restricted access for Election Officers and Screening Officers.
- No voter or candidate personal dashboards.
- Strong separation between voter identity and ballot selections.
- Controlled tallying, verification and certification.
- Auditable administrative actions.

## 2. User Types and Access

### Platform Owner
Full access to:
- Create, edit, duplicate, publish and archive elections.
- Manage departmental settings, positions, candidates and voters.
- Appoint Election Officers and Screening Officers.
- Create independent and election-linked screening exercises.
- Configure email templates and notifications.
- Monitor elections and screening.
- Review, verify and certify results.
- Generate reports and view audit logs.
- Manage security and platform settings.

### Election Officer
A restricted workspace for assigned elections:
- View assigned elections and tasks.
- Manage authorised voter or candidate records.
- Monitor accreditation and election status.
- Record incidents.
- Prepare reports.
- Access only explicitly assigned functions.

### Screening Officer
A restricted workspace for assigned screening exercises:
- View assigned applicants and screening sheets.
- Review submissions.
- Enter scores, comments and recommendations.
- Save draft assessments and submit completed assessments.
- View assessment history and deadlines.
- Print assigned assessment sheets.

### Voter
No dashboard or permanent Electionary account. A voter can:
- Receive an accreditation email.
- Open a secure, time-limited, single-use link.
- Complete eligibility verification.
- Access the ballot when voting is open.
- Submit one ballot.
- Receive a non-revealing confirmation.

### Candidate
No personal dashboard. Candidate records are managed by the Platform Owner or authorised Election Officers. Approved candidate information may appear on the public election page.

## 3. Platform Owner Dashboard

Dashboard summaries:
- Total, draft, upcoming, active, completed and archived elections.
- Elections awaiting verification.
- Registered and eligible voters.
- Accreditation progress.
- Screening exercises in progress or awaiting approval.
- Assigned officers.
- Recent administrative activity.
- Email delivery summaries.
- Alerts requiring attention.

Main navigation:
1. Dashboard
2. Elections
3. Positions
4. Candidates
5. Voters
6. Accreditation
7. Screening Centre
8. Election Officers
9. Screening Officers
10. Bulk Import
11. Email Management
12. Results and Reports
13. Complaints and Appeals
14. Archives
15. Audit Logs
16. Settings

Navigation and actions must be permission-aware.

## 4. Physics Department Election Management

### Multiple elections
The Platform Owner can create and manage multiple departmental elections, such as:
- Physics Students' Association elections.
- Class representative elections.
- Departmental committee elections.
- Special or supplementary elections.
- By-elections.
- Other departmental polls approved by the department.

Each election has its own name, session, positions, candidates, voter register, eligibility rules, officers, timetable, voting configuration, optional screening, results, audit history and archive. Different elections may run at different stages simultaneously.

### Election creation
The owner can:
- Enter election name, type, session and description.
- Add guidelines and branding.
- Configure stages and deadlines.
- Add positions and candidate eligibility rules.
- Configure voter eligibility.
- Assign officers and permissions.
- Enable or disable screening.
- Configure ballot and result-publication rules.
- Preview the public page.
- Save as draft or publish.

### Configurable election lifecycle
Suggested stages:
1. Draft
2. Registration
3. Candidate nomination
4. Screening (optional)
5. Campaign period (optional)
6. Voter accreditation
7. Voting
8. Tally and verification
9. Certification
10. Result declaration
11. Archive

The owner chooses which stages apply to each election.

### Election controls
- Open, close, suspend and resume voting.
- Extend deadlines through a documented approval process.
- Record election incidents.
- Require reasons for sensitive changes.
- Require additional approval for critical actions.
- Prevent unapproved changes to rules after voting begins.

## 5. Position Management

- Create and edit positions.
- Set number of available seats.
- Add position descriptions.
- Define candidate eligibility.
- Configure voting method and maximum selections.
- Configure abstention where permitted.
- Set display order.
- Associate candidates with positions.
- Prevent invalid or duplicate assignments.

The owner configures the actual departmental positions for each election.

## 6. Candidate Management

- Add candidates manually or by bulk import.
- Edit candidate details.
- Upload photographs and documents.
- Add biographies and manifestos.
- Assign candidates to positions.
- Record nomination details.
- Record screening status where applicable.
- Approve or reject nominations.
- Record withdrawals or disqualifications.
- Publish approved candidate information.
- Export candidate records.

Candidates do not receive dashboards.

## 7. Voter Management

- Add voters manually.
- Bulk import voters from CSV or Excel.
- Edit voter records.
- Assign voters to elections.
- Record name, email and approved departmental identifier.
- Group by level or class where needed.
- Validate required fields.
- Detect duplicate identifiers and email addresses.
- Manage eligibility status.
- Export voter registers.
- View registration and eligibility summaries.

Collect only information needed to establish eligibility and administer the election. Keep voter identity records separate from ballot contents.

## 8. Bulk Import and Export

Import support:
- Voters.
- Candidates.
- Election Officers.
- Screening Officers.
- Screening applicants.
- Positions, where appropriate.
- Approved screening assessment records, where appropriate.

Import workflow:
1. Download CSV or Excel template.
2. Complete and upload the file.
3. Map spreadsheet columns.
4. Preview records.
5. Validate fields and formats.
6. Detect duplicates.
7. Show accepted, rejected and warning records.
8. Run a dry-run validation.
9. Confirm import.
10. Generate an import summary and downloadable error report.

Support bulk officer invitations after import. Voter accreditation emails must use the separate accreditation workflow.

## 9. Voter Accreditation and Email Access

Voters do not need permanent accounts or passwords.

Process:
1. The owner imports or registers eligible voters.
2. Electionary generates a secure, single-use accreditation credential.
3. Electionary emails the accreditation link.
4. The voter opens the link and completes required verification.
5. The system checks eligibility and whether the credential was already used.
6. If voting is open, the voter is admitted to the ballot.
7. The system records use of the entitlement separately from the ballot.
8. The voter receives a non-revealing confirmation.

Requirements:
- Unique credentials.
- Short expiry periods.
- Single-use enforcement.
- Secure token storage.
- Replay and duplicate-use protection.
- Rate limiting.
- Email ownership verification where required.
- Controlled resend and recovery procedures.
- Bounce and delivery-failure handling.
- No vote selections in emails or confirmations.

## 10. Secret and Encrypted Voting

Ballot secrecy is a primary requirement.

Required properties:
- No administrator can look up how a named voter voted.
- Eligibility records are separated from ballot contents.
- Ballots are encrypted before persistent storage.
- Submitted ballots cannot be edited through ordinary administrative functions.
- Duplicate accepted ballots are prevented.
- Confirmation does not reveal selections.
- Unauthorised access to ballots and tally material is prevented.
- Audit records do not join voter identity to vote selections.

Recommended architecture:
1. Eligibility service verifies entitlement.
2. Credential service issues and validates anonymous voting entitlement.
3. Ballot box accepts encrypted ballots without voter identity.
4. Tally service verifies and counts accepted encrypted ballots.
5. Trustee/decryption process enables threshold decryption of the aggregate tally after voting closes.

Use a recognised, independently reviewed anonymous or end-to-end verifiable voting protocol. Do not invent a cryptographic scheme.

### Decryption and tally
- Close voting before tally decryption.
- Freeze and record the accepted ballot set.
- Use separate trustee credentials or key shares.
- Require a configured threshold of trustees.
- Do not give one ordinary administrator all decryption authority.
- Decrypt the authorised aggregate tally, not a list connecting voters to choices.
- Retain tally and verification evidence.
- Verify results before certification.
- Independently review the protocol and implementation before a real departmental election.

Neon and Vercel do not automatically make an election secret or secure. Do not claim strong secrecy or end-to-end verifiability until implemented and independently assessed.

## 11. Election Results and Certification

- Calculate totals by position.
- Calculate candidate totals and percentages.
- Calculate turnout.
- Display eligible and accredited voter counts.
- Identify ties and apply configured tie-resolution procedures.
- Generate preliminary results.
- Mark results under verification.
- Record verification checks.
- Require authorised certification.
- Publish official results.
- Generate PDF result sheets.
- Export CSV and Excel.
- Preserve certified result versions.
- Require a documented, audited process for corrections.

Result states:
- Not available.
- Tally pending.
- Preliminary.
- Under verification.
- Under review.
- Certified.
- Officially declared.

## 12. Independent Screening Centre

Screening must work independently of elections and may also be attached to an election.

### Screening exercise management
- Create screening exercises.
- Set title, description, instructions and deadlines.
- Add applicants manually or by bulk import.
- Create screening sheets.
- Assign screening officers.
- Configure scoring and approval rules.
- Save drafts and publish invitations.
- Close submissions.
- Review and publish outcomes.
- Archive exercises.

### Screening sheet builder
Supported fields:
- Short text and long text.
- Number and date.
- Dropdown.
- Single-choice and multiple-choice.
- Checkbox.
- File upload.
- Yes/no.
- Score.
- Reviewer comment.
- Signature or acknowledgement, where appropriate.

Builder features:
- Required and optional fields.
- Sections and instructions.
- Scoring criteria and weighted scores.
- Maximum scores and pass marks.
- Conditional questions where practical.
- Reusable templates.
- Preview before publication.

### Assessment and evaluation
- Assign applicants to reviewers.
- Assign multiple reviewers to an applicant.
- Enter scores and comments.
- Save drafts and submit assessments.
- Track incomplete assessments.
- Calculate weighted totals.
- Apply configured pass marks.
- Flag missing or conflicting assessments.
- Allow authorised moderation.
- Approve final outcomes.

### Screening reports and printing
Generate:
- Individual applicant screening sheet.
- Individual score report.
- Applicant list.
- Attendance register.
- Reviewer assessment report.
- Consolidated screening result.
- Final approved result list.
- Screening exercise summary.

Support PDF printing and CSV/Excel export. Screening result states should include draft, under review, approved, published and archived.

## 13. Screening Officer Dashboard

- Assigned screening exercises.
- Assigned applicants.
- Instructions and screening sheets.
- Applicant submissions.
- Assessment forms.
- Score entry and reviewer comments.
- Draft and submitted assessments.
- Assessment history.
- Deadline reminders.
- Printable assessment sheets.

Screening Officers cannot access elections, voter registers, encrypted ballots, decryption keys or final publication controls unless separately granted explicit permissions.

## 14. Election Officer Workspace

- View assigned elections and tasks.
- Manage authorised candidate records.
- Manage authorised voter records.
- Monitor accreditation.
- View election timetable and status.
- Record incidents.
- Prepare reports.
- Receive notifications.

Permissions must be configurable and limited to the assigned election.

## 15. Public Election Website

Each published election may have:
- Election name and description.
- Physics Department information.
- Election timetable.
- Guidelines.
- Positions.
- Approved candidate names and photographs.
- Candidate manifestos.
- Announcements.
- Voting instructions.
- Election status.
- Official certified results.
- FAQs and contact information.

The owner controls what is public. Private voter records, screening assessments and ballot information must never be exposed.

## 16. Email Management

Use Resend or another configurable transactional email provider through Vercel server-side functions.

Officer emails:
- Officer invitation.
- Account activation.
- Magic login link.
- Password reset.
- Security alert.
- Role or assignment notification.

Voter emails:
- Accreditation invitation.
- Accreditation reminder.
- Voting instructions.
- Voting-period announcement.
- Non-revealing submission confirmation.

Screening emails:
- Screening invitation.
- Deadline reminder.
- Assessment assignment.
- Assessment reminder.
- Submission confirmation.
- Outcome notification, where enabled.

Email management:
- Editable templates.
- Election branding.
- Preview and test email.
- Bulk sending.
- Delivery status.
- Bounce and failure tracking.
- Retry controls.
- Email event history.

Never email permanent passwords in plain text. Officers should receive time-limited, single-use invitation or password-setup links. Magic links must expire and be single-use.

## 17. Complaints and Appeals

- Submit election or screening complaints.
- Assign complaints to authorised officers.
- Record categories and investigation notes.
- Upload supporting documents.
- Track status.
- Record decisions and reasons.
- Manage appeals.
- Notify relevant parties.
- Generate reports.

## 18. Audit Logs and Accountability

Log:
- Election creation and configuration changes.
- Position and candidate changes.
- Voter imports and eligibility changes.
- Officer appointments and permission changes.
- Screening form and scoring changes.
- Assessment submissions and approvals.
- Voting open, suspension, resumption and closure.
- Tally and certification actions.
- Result publication.
- Complaint decisions.
- Data exports.
- Authentication and security events.

Each record should include actor, action, affected record, timestamp and relevant reason or approval reference. Audit logs must not expose ballot contents or associate voter identities with selections. Protect critical logs against unauthorised alteration.

## 19. Archives and Records

- Archive completed elections and screening exercises.
- Preserve approved candidate lists and certified results.
- Preserve final screening sheets and reports.
- Preserve timetables and public notices.
- Preserve relevant audit records.
- Search historical elections and screening exercises.
- Download authorised archived documents.
- Apply retention and deletion rules.

## 20. Reports and Analytics

Election reports:
- Election summary.
- Candidate register.
- Voter register.
- Eligibility report.
- Accreditation report.
- Turnout report.
- Certified result report.
- Incident report.
- Complaint report.
- Officer activity report.

Screening reports:
- Applicant register.
- Attendance.
- Individual assessment.
- Reviewer assessment.
- Score summary.
- Configured pass/fail summary.
- Final approved results.
- Screening officer activity.

Export formats: PDF, CSV and Excel. Reports must respect permissions and never disclose secret ballot information.

## 21. Notifications

- Officer invitations and assignment updates.
- Election stage reminders.
- Accreditation reminders.
- Voting opening and closing alerts.
- Screening invitations and deadlines.
- Assessment assignments and reminders.
- Result approval requests.
- Complaint updates.
- System security alerts.

Email and in-platform notifications are required. WhatsApp integration may be considered later.

## 22. Security and Privacy

- Server-side authentication and authorisation.
- Role-based access control.
- Multi-factor authentication for privileged accounts.
- Reputable password hashing and authentication.
- Short-lived, single-use magic links.
- Rate limiting and abuse protection.
- Secure session management.
- CSRF protection where applicable.
- Server-side input validation.
- Parameterised database queries.
- Secure file-upload validation.
- Private storage for sensitive documents.
- Encryption in transit and at rest where supported.
- Secrets stored in Vercel environment variables.
- Least-privilege database and application roles.
- Backups and tested restoration.
- Security monitoring.
- Independent penetration testing.
- Independent cryptographic and election-protocol review.

No administrator interface should provide a way to reveal an individual's ballot selections.

## 23. Technical Architecture

| Component | Proposed technology |
|---|---|
| Frontend | React, TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS |
| Hosting | Vercel |
| Database | Neon PostgreSQL |
| ORM | Drizzle ORM |
| Validation | Zod |
| Email | Resend |
| Authentication | Reputable server-side authentication solution |
| File storage | Private S3-compatible object storage |
| Reports | Server-side PDF generation |
| Spreadsheet support | CSV and XLSX processing |
| Testing | Vitest and Playwright |
| Monitoring | Application error and security monitoring |

Architecture requirements:
- Browser clients never connect directly to Neon.
- Privileged database operations run server-side.
- Database credentials and email API keys never appear in browser code.
- Use pooled database connections for serverless requests where appropriate.
- Use controlled database migrations.
- Separate development, staging and production.
- Validate inputs and permissions on every protected operation.
- Keep private files private by default.

## 24. Suggested Database Domains

Department and platform:
- `department_settings`
- `platform_users`
- `roles`
- `permissions`
- `user_roles`
- `officer_assignments`

Elections:
- `elections`
- `election_stages`
- `election_settings`
- `positions`
- `candidates`
- `candidate_documents`
- `voters`
- `voter_eligibility`
- `accreditation_credentials`
- `election_officers`
- `election_incidents`

Secret voting:
- `anonymous_voting_credentials`
- `spent_credentials`
- `encrypted_ballots`
- `ballot_verification_records`
- `tally_sessions`
- `trustee_records`
- `decryption_approvals`
- `certified_results`

The final schema must follow the selected, independently reviewed anonymous voting protocol. Do not create a direct foreign-key relationship or lookup path joining voter identity to ballot selections.

Screening:
- `screening_exercises`
- `screening_templates`
- `screening_sections`
- `screening_fields`
- `screening_applicants`
- `screening_officers`
- `screening_assignments`
- `screening_submissions`
- `screening_assessments`
- `screening_scores`
- `screening_approvals`
- `screening_results`

Supporting services:
- `email_templates`
- `email_events`
- `notifications`
- `complaints`
- `appeals`
- `documents`
- `audit_logs`
- `imports`
- `exports`
- `archives`

These are planning names, not a substitute for schema design and threat modelling.

## 25. Development Phases

### Phase 1: Foundation
- Project setup and Vercel deployment.
- Neon connection and migrations.
- Authentication.
- Platform Owner account.
- Roles, permissions and audit foundation.

### Phase 2: Department Administration
- Physics Department settings.
- Platform Owner dashboard.
- Officer management.
- Election creation and multiple-election management.
- Election lifecycle.

### Phase 3: Election Records
- Positions.
- Candidates.
- Voters.
- Bulk import and export.
- Public election pages.

### Phase 4: Email and Accreditation
- Resend integration.
- Officer invitations and password setup.
- Magic links.
- Voter accreditation emails.
- Credential verification, expiry and replay protection.

### Phase 5: Screening Centre
- Independent and election-linked screening.
- Screening sheet builder.
- Applicant management.
- Screening Officer dashboard.
- Assessment, scoring and approval.
- Printable reports.

### Phase 6: Secret Voting Engine
- Threat model.
- Select and document a recognised anonymous voting protocol.
- Separate eligibility and anonymous credentials.
- Encrypted ballot handling.
- Ballot validation.
- Controlled tally and threshold decryption.
- Verification evidence.
- Independent security and cryptographic review.

Do not replace this phase with a simple table storing voter IDs beside candidate selections.

### Phase 7: Results and Governance
- Preliminary results.
- Verification and certification.
- Public result publication.
- Complaints and appeals.
- Incident management.
- Audit reports.

### Phase 8: Archives and Reporting
- PDF reports.
- Excel and CSV exports.
- Screening printouts.
- Archives and historical search.

### Phase 9: Testing and Production Readiness
- Unit, integration and end-to-end tests.
- Permission and import tests.
- Email delivery tests.
- Backup restoration tests.
- Security testing.
- Independent voting-protocol review.
- Production deployment checklist.

## 26. Minimum Release Acceptance Criteria

The first production release is not complete until:
- The Platform Owner can securely log in.
- Multiple Physics Department elections can be created and managed independently.
- Each election has its own positions, candidates, voters, officers and schedule.
- Voters can be imported and validated in bulk.
- Officers can be invited by email and securely activate accounts.
- Voters can use secure accreditation links without personal dashboards.
- Candidate information can be managed without candidate dashboards.
- Screening can be created independently or linked to an election.
- Screening Officers have restricted workspaces.
- Screening forms support configurable fields and scoring.
- Screening results can be approved, printed and exported.
- Secret voting uses a reviewed anonymous ballot protocol.
- No administrator can link a named voter to their selections.
- Tallying and decryption follow controlled procedures.
- Results require verification and certification before official publication.
- Sensitive actions are logged.
- Reports and archives respect permissions.
- Database backups and recovery are tested.
- Independent security review is completed before a real election uses the secret voting system.

## 27. Explicitly Out of Scope

- Voter personal dashboards.
- Candidate personal dashboards.
- Candidate social networking.
- Candidate-to-voter messaging.
- Public user profiles.
- Social feeds.
- A multi-institution commercial marketplace in the initial version.

The initial product is for the Physics Department. It may support multiple elections and many screening exercises within that department, but it is not initially a multi-tenant marketplace for unrelated organisations.

## 28. Final Product Definition

**Electionary is the Physics Department Election and Screening Management System.**

It provides one central administration platform for creating multiple departmental elections, managing candidates and voters, appointing election and screening officers, conducting independent or election-linked screening, sending secure email invitations and voter accreditation links, running confidential encrypted elections, verifying and certifying results, generating printable reports and preserving departmental records.

The Platform Owner controls the system. Election Officers and Screening Officers receive restricted workspaces. Voters use secure accreditation and voting pages without dashboards. Candidates are managed administratively and do not need personal dashboards.

**The defining requirement is trustworthy administration with strong ballot secrecy, not merely putting a ballot form online.**
