import bcrypt from 'bcryptjs';
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { db } from './db';
import { platformUsers, userRoles, roles } from '@db/schema';
import { eq } from 'drizzle-orm';

const SESSION_SECRET = process.env.SESSION_SECRET || 'change-me-in-production';
const SESSION_NAME = 'electionary_session';
const SESSION_MAX_AGE = 60 * 60 * 8;

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

function sign(value: string): string {
  const hmac = createHmac('sha256', SESSION_SECRET);
  hmac.update(value);
  return hmac.digest('base64url');
}

export function serializeSession(user: SessionUser): string {
  const payload = Buffer.from(JSON.stringify(user)).toString('base64url');
  const sig = sign(payload);
  return `${payload}.${sig}`;
}

export function deserializeSession(value: string): SessionUser | null {
  const [payload, sig] = value.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SessionUser;
  } catch {
    return null;
  }
}

export function getSessionFromReq(req: { headers: { cookie?: string } }): SessionUser | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|; )${SESSION_NAME}=([^;]+)`));
  if (!match) return null;
  return deserializeSession(decodeURIComponent(match[1]));
}

export function setSessionCookie(res: { setHeader: (name: string, value: string | string[]) => void }, user: SessionUser): void {
  res.setHeader('Set-Cookie', [
    `${SESSION_NAME}=${encodeURIComponent(serializeSession(user))}; HttpOnly; Path=/; Max-Age=${SESSION_MAX_AGE}; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`,
  ]);
}

export function destroySessionCookie(res: { setHeader: (name: string, value: string | string[]) => void }): void {
  res.setHeader('Set-Cookie', [
    `${SESSION_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`,
  ]);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function authenticateUser(email: string, password: string): Promise<SessionUser | null> {
  const [user] = await db.select().from(platformUsers).where(eq(platformUsers.email, email));
  if (!user || !user.password_hash || !user.is_active) return null;
  const ok = await comparePassword(password, user.password_hash);
  if (!ok) return null;
  const [roleRow] = await db
    .select({ name: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.role_id, roles.id))
    .where(eq(userRoles.user_id, user.id));
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: roleRow?.name ?? user.role,
  };
}

export async function getCurrentUser(req: { headers: { cookie?: string } }): Promise<SessionUser | null> {
  return getSessionFromReq(req);
}

export async function requireRole(req: { headers: { cookie?: string } }, allowed: string[]): Promise<SessionUser> {
  const user = await getSessionFromReq(req);
  if (!user) throw new Error('Unauthenticated');
  if (!allowed.includes(user.role)) throw new Error('Forbidden');
  return user;
}

export function generateToken(): string {
  return randomBytes(32).toString('hex');
}
