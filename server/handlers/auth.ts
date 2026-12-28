import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import {
  authenticateUser,
  setSessionCookie,
  destroySessionCookie,
  getSessionFromReq,
  hashPassword,
  comparePassword,
} from '../../lib/auth';
import { generateMFASecret, verifyTOTP } from '../../lib/mfa';
import {
  platformUsers,
  magicLinkTokens,
  officerInvitations,
  officerAssignments,
  electionOfficers,
  screeningOfficers,
} from '../../db/schema';
import { json, handleError, getBody } from '../lib/response';
import { sendMagicLinkEmail } from '../../lib/email';
import { generateSecureToken, hashToken, expiresInMinutes } from '../../lib/tokens';
import { auditLog } from '../../lib/audit';
import { notifyUser } from '../../lib/notifications';
import { eq, and, isNull, gt } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method === 'GET') {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const action = url.searchParams.get('action');

      if (action === 'me') {
        const session = getSessionFromReq(req);
        if (!session) return json(res, 401, { error: 'Unauthenticated' });
        const [row] = await db
          .select()
          .from(platformUsers)
          .where(eq(platformUsers.id, session.id));
        if (!row || !row.is_active) return json(res, 401, { error: 'Unauthenticated' });
        return json(res, 200, {
          user: {
            id: row.id,
            email: row.email,
            name: row.name,
            role: row.role,
            mfa_enabled: row.mfa_enabled,
          },
        });
      }

      if (action === 'verify-magic-link') {
        const token = url.searchParams.get('token');
        if (!token) return json(res, 400, { error: 'Token required' });
        const tokenHash = hashToken(token);
        const [row] = await db
          .select()
          .from(magicLinkTokens)
          .where(
            and(
              eq(magicLinkTokens.token_hash, tokenHash),
              isNull(magicLinkTokens.used_at),
              gt(magicLinkTokens.expires_at, new Date())
            )
          );
        if (!row) return json(res, 400, { error: 'Invalid or expired link' });
        await db
          .update(magicLinkTokens)
          .set({ used_at: new Date() })
          .where(eq(magicLinkTokens.id, row.id));
        const [user] = await db
          .select()
          .from(platformUsers)
          .where(eq(platformUsers.id, row.user_id));
        if (!user || !user.is_active) return json(res, 400, { error: 'Account unavailable' });
        if (user.mfa_enabled) {
          return json(res, 400, {
            error: 'MFA is enabled for this account; sign in with your password and authenticator code',
          });
        }
        const sessionUser = {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
        setSessionCookie(res, sessionUser);
        await auditLog({
          actorId: user.id,
          action: 'login_via_magic_link',
          affectedRecord: 'platform_users',
          affectedRecordId: user.id,
        });
        return json(res, 200, { user: sessionUser });
      }

      if (action === 'check-invite') {
        const token = url.searchParams.get('token');
        if (!token) return json(res, 400, { error: 'Token required' });
        const [invite] = await db
          .select()
          .from(officerInvitations)
          .where(
            and(
              eq(officerInvitations.token_hash, hashToken(token)),
              isNull(officerInvitations.used_at),
              gt(officerInvitations.expires_at, new Date())
            )
          );
        if (!invite) return json(res, 404, { error: 'Invalid or expired invitation' });
        return json(res, 200, {
          invitation: {
            email: invite.email,
            role: invite.role,
            election_id: invite.election_id,
            screening_exercise_id: invite.screening_exercise_id,
          },
        });
      }

      return json(res, 400, { error: 'Unknown action' });
    }

    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
    const body = await getBody<Record<string, any>>(req);
    const action = body.action;

    if (action === 'login') {
      const { email, password } = body as { email: string; password: string };
      if (!email || !password) return json(res, 400, { error: 'Email and password required' });
      const user = await authenticateUser(email, password);
      if (!user) return json(res, 401, { error: 'Invalid credentials' });
      const [row] = await db
        .select()
        .from(platformUsers)
        .where(eq(platformUsers.id, user.id));
      if (row?.mfa_enabled) {
        const code = typeof body.mfa_code === 'string' ? body.mfa_code.trim() : '';
        if (!code) {
          return json(res, 401, { error: 'MFA code required', mfaRequired: true });
        }
        if (!row.mfa_secret || !verifyTOTP(code, row.mfa_secret)) {
          return json(res, 401, { error: 'Invalid MFA code', mfaRequired: true });
        }
      }
      setSessionCookie(res, user);
      await db
        .update(platformUsers)
        .set({ last_login_at: new Date() })
        .where(eq(platformUsers.id, user.id));
      await auditLog({
        actorId: user.id,
        action: 'login',
        affectedRecord: 'platform_users',
        affectedRecordId: user.id,
        metadata: { mfa: !!row?.mfa_enabled },
      });
      return json(res, 200, { user: { ...user, mfa_enabled: !!row?.mfa_enabled } });
    }

    if (action === 'mfa-setup' || action === 'mfa-enable' || action === 'mfa-disable') {
      const session = getSessionFromReq(req);
      if (!session) return json(res, 401, { error: 'Unauthenticated' });
      const [row] = await db
        .select()
        .from(platformUsers)
        .where(eq(platformUsers.id, session.id));
      if (!row || !row.is_active) return json(res, 401, { error: 'Unauthenticated' });

      if (action === 'mfa-setup') {
        if (row.mfa_enabled) {
          return json(res, 400, { error: 'MFA is already enabled. Disable it first to re-enroll.' });
        }
        const { secret, uri } = generateMFASecret(row.email);
        await db
          .update(platformUsers)
          .set({ mfa_secret: secret, mfa_enabled: false, updated_at: new Date() })
          .where(eq(platformUsers.id, row.id));
        return json(res, 200, { secret, uri });
      }

      if (action === 'mfa-enable') {
        const code = typeof body.code === 'string' ? body.code.trim() : '';
        if (!code) return json(res, 400, { error: 'Authenticator code required' });
        if (!row.mfa_secret) {
          return json(res, 400, { error: 'Start MFA setup before enabling' });
        }
        if (!verifyTOTP(code, row.mfa_secret)) {
          return json(res, 400, { error: 'Invalid authenticator code' });
        }
        await db
          .update(platformUsers)
          .set({ mfa_enabled: true, updated_at: new Date() })
          .where(eq(platformUsers.id, row.id));
        await auditLog({
          actorId: row.id,
          action: 'mfa_enabled',
          affectedRecord: 'platform_users',
          affectedRecordId: row.id,
        });
        return json(res, 200, { ok: true, mfa_enabled: true });
      }

      const password = typeof body.password === 'string' ? body.password : '';
      if (!password) return json(res, 400, { error: 'Password required to disable MFA' });
      if (!row.password_hash || !(await comparePassword(password, row.password_hash))) {
        return json(res, 401, { error: 'Invalid password' });
      }
      await db
        .update(platformUsers)
        .set({ mfa_enabled: false, mfa_secret: null, updated_at: new Date() })
        .where(eq(platformUsers.id, row.id));
      await auditLog({
        actorId: row.id,
        action: 'mfa_disabled',
        affectedRecord: 'platform_users',
        affectedRecordId: row.id,
      });
      return json(res, 200, { ok: true, mfa_enabled: false });
    }

    if (action === 'magic-link') {
      const email = (body as { email: string }).email;
      if (!email) return json(res, 400, { error: 'Email required' });
      const [user] = await db
        .select()
        .from(platformUsers)
        .where(eq(platformUsers.email, email));
      if (user) {
        const token = generateSecureToken();
        await db.insert(magicLinkTokens).values({
          user_id: user.id,
          token_hash: hashToken(token),
          expires_at: expiresInMinutes(15),
        });
        const link = `${process.env.APP_URL || 'http://localhost:5173'}/auth/verify?token=${token}`;
        await sendMagicLinkEmail(email, link).catch((err) => console.error('Email failed', err));
      }
      return json(res, 200, {
        message: 'If an account exists, a magic link has been sent',
      });
    }

    if (action === 'accept-invite') {
      const { token, name, password } = body as {
        token: string;
        name: string;
        password: string;
      };
      if (!token || !name || !password) {
        return json(res, 400, { error: 'Token, name and password are required' });
      }
      if (password.length < 8) {
        return json(res, 400, { error: 'Password must be at least 8 characters' });
      }
      const [invite] = await db
        .select()
        .from(officerInvitations)
        .where(
          and(
            eq(officerInvitations.token_hash, hashToken(token)),
            isNull(officerInvitations.used_at),
            gt(officerInvitations.expires_at, new Date())
          )
        );
      if (!invite) return json(res, 400, { error: 'Invalid or expired invitation' });
      const [existing] = await db
        .select()
        .from(platformUsers)
        .where(eq(platformUsers.email, invite.email));
      if (existing) return json(res, 400, { error: 'An account with this email already exists' });

      const passwordHash = await hashPassword(password);
      const [user] = await db
        .insert(platformUsers)
        .values({
          email: invite.email,
          name,
          password_hash: passwordHash,
          role: invite.role,
          email_verified: true,
        })
        .returning();
      await db
        .update(officerInvitations)
        .set({ used_at: new Date() })
        .where(eq(officerInvitations.id, invite.id));
      await db.insert(officerAssignments).values({
        user_id: user.id,
        role: invite.role,
        election_id: invite.election_id,
        screening_exercise_id: invite.screening_exercise_id,
      });
      if (invite.role === 'election_officer' && invite.election_id) {
        await db.insert(electionOfficers).values({
          election_id: invite.election_id,
          user_id: user.id,
          assigned_by: invite.invited_by,
        });
      }
      if (invite.role === 'screening_officer' && invite.screening_exercise_id) {
        await db.insert(screeningOfficers).values({
          exercise_id: invite.screening_exercise_id,
          user_id: user.id,
          assigned_by: invite.invited_by,
        });
      }
      const sessionUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      };
      setSessionCookie(res, sessionUser);
      await auditLog({
        actorId: user.id,
        action: 'officer_invite_accepted',
        affectedRecord: 'officer_invitations',
        affectedRecordId: invite.id,
        metadata: { role: invite.role },
      });
      await notifyUser(invite.invited_by, {
        title: 'Officer invitation accepted',
        message: `${name} (${invite.email}) accepted the ${invite.role.replace('_', ' ')} invitation.`,
        type: 'officer',
      });
      return json(res, 200, { user: sessionUser });
    }

    if (action === 'logout') {
      destroySessionCookie(res);
      return json(res, 200, { ok: true });
    }

    return json(res, 400, { error: 'Unknown action' });
  } catch (error) {
    await handleError(res, error);
  }
}
