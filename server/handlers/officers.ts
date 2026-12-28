import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { officerInvitations, platformUsers } from '../../db/schema';
import { sendOfficerInvitationEmail } from '../../lib/email';
import { generateSecureToken, hashToken, expiresInMinutes } from '../../lib/tokens';
import { auditLog } from '../../lib/audit';
import { desc, ne } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(req, res, ['platform_owner'], async (user) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);

      if (req.method === 'GET') {
        const invitations = await db
          .select()
          .from(officerInvitations)
          .orderBy(desc(officerInvitations.created_at));
        const officers = await db
          .select({
            id: platformUsers.id,
            email: platformUsers.email,
            name: platformUsers.name,
            role: platformUsers.role,
            is_active: platformUsers.is_active,
            created_at: platformUsers.created_at,
          })
          .from(platformUsers)
          .where(ne(platformUsers.role, 'platform_owner'));
        return json(res, 200, {
          invitations: invitations.map(({ token_hash, ...rest }) => rest),
          officers,
        });
      }

      if (req.method === 'POST') {
        const body = await getBody(req);
        const { email, role, election_id, screening_exercise_id } = body;
        if (!email || !role) return json(res, 400, { error: 'email and role required' });
        if (!['election_officer', 'screening_officer'].includes(role)) {
          return json(res, 400, { error: 'Invalid role' });
        }
        const token = generateSecureToken();
        const [invite] = await db
          .insert(officerInvitations)
          .values({
            email,
            role,
            election_id: election_id || null,
            screening_exercise_id: screening_exercise_id || null,
            token_hash: hashToken(token),
            expires_at: expiresInMinutes(60 * 48),
            invited_by: user.id,
          })
          .returning();
        const link = `${process.env.APP_URL || 'http://localhost:5173'}/auth/accept-invite?token=${token}`;
        let emailSent = true;
        try {
          await sendOfficerInvitationEmail(email, role.replace('_', ' '), link);
        } catch (err) {
          emailSent = false;
          console.error('Officer invite email failed', err);
        }
        await auditLog({
          actorId: user.id,
          action: 'officer_invited',
          affectedRecord: 'officer_invitations',
          affectedRecordId: invite.id,
          metadata: { email, role, election_id, screening_exercise_id },
        });
        return json(res, 201, {
          invitation: { id: invite.id, email, role, election_id, screening_exercise_id },
          emailSent,
          link,
        });
      }

      return json(res, 405, { error: 'Method not allowed' });
    });
  } catch (error) {
    await handleError(res, error);
  }
}
