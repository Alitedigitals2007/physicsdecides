import { db } from '../../lib/db';
import { accreditationCredentials, anonymousVotingCredentials, voters } from '../../db/schema';
import { sendAccreditationEmail, sendVotingLinkEmail } from '../../lib/email';
import { deriveVotingToken, generateSecureToken, expiresInMinutes, hashToken } from '../../lib/tokens';
import { and, desc, eq } from 'drizzle-orm';

export type AccreditationCredential = typeof accreditationCredentials.$inferSelect;

export function appUrl() {
  return (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
}

export function buildAccreditationLink(token: string) {
  return `${appUrl()}/accreditation?token=${encodeURIComponent(token)}`;
}

export function buildVotingLink(electionId: string, token: string) {
  return `${appUrl()}/vote?election_id=${encodeURIComponent(electionId)}&credential=${encodeURIComponent(token)}`;
}

/**
 * Get (or create) the anonymous voting credential for an accredited voter.
 * Only the hash of the derived token is stored, so the ballot box still has no
 * direct voter link. If the voter has already used their credential, the
 * caller can detect that via `alreadyUsed` and avoid sending another link.
 */
export async function ensureVotingCredential(voterId: string, electionId: string) {
  const token = deriveVotingToken(voterId, electionId);
  const credentialHash = hashToken(token);
  const [existing] = await db
    .select()
    .from(anonymousVotingCredentials)
    .where(
      and(
        eq(anonymousVotingCredentials.election_id, electionId),
        eq(anonymousVotingCredentials.credential_hash, credentialHash)
      )
    );
  if (existing) {
    return {
      token,
      credential: existing,
      created: false,
      alreadyUsed: existing.is_used,
    };
  }
  const [credential] = await db
    .insert(anonymousVotingCredentials)
    .values({
      election_id: electionId,
      credential_hash: credentialHash,
      is_used: false,
    })
    .returning();
  return {
    token,
    credential,
    created: true,
    alreadyUsed: false,
  };
}

export async function getVoterCredentialHistory(voterId: string, electionId: string) {
  return db
    .select()
    .from(accreditationCredentials)
    .where(
      and(
        eq(accreditationCredentials.voter_id, voterId),
        eq(accreditationCredentials.election_id, electionId)
      )
    )
    .orderBy(desc(accreditationCredentials.created_at));
}

export async function hasUsedAccreditation(voterId: string, electionId: string) {
  const history = await getVoterCredentialHistory(voterId, electionId);
  return history.some((c) => c.status === 'used');
}

export async function ensureAccreditationCredential(
  voterId: string,
  electionId: string,
  options: { forceNew?: boolean } = {}
): Promise<{
  credential: AccreditationCredential;
  link: string | null;
  reused: boolean;
  alreadyUsed: boolean;
}> {
  const history = await getVoterCredentialHistory(voterId, electionId);
  const used = history.find((c) => c.status === 'used');
  if (used) {
    return { credential: used, link: null, reused: false, alreadyUsed: true };
  }
  const now = Date.now();
  const usable = history.find(
    (c) => c.status === 'pending' && new Date(c.expires_at).getTime() > now
  );
  if (usable && !options.forceNew) {
    return {
      credential: usable,
      link: buildAccreditationLink(usable.token),
      reused: true,
      alreadyUsed: false,
    };
  }
  if (options.forceNew) {
    for (const row of history) {
      if (row.status === 'pending') {
        await db
          .update(accreditationCredentials)
          .set({ status: 'revoked' })
          .where(eq(accreditationCredentials.id, row.id));
      }
    }
  }
  for (const row of history) {
    if (row.status === 'pending' && new Date(row.expires_at).getTime() <= now) {
      await db
        .update(accreditationCredentials)
        .set({ status: 'expired' })
        .where(eq(accreditationCredentials.id, row.id));
    }
  }
  const token = generateSecureToken();
  const [credential] = await db
    .insert(accreditationCredentials)
    .values({
      voter_id: voterId,
      election_id: electionId,
      token,
      expires_at: expiresInMinutes(60 * 48),
    })
    .returning();
  return {
    credential,
    link: buildAccreditationLink(token),
    reused: false,
    alreadyUsed: false,
  };
}

export async function markVoterAccredited(voterId: string) {
  await db
    .update(voters)
    .set({ is_accredited: true, updated_at: new Date() })
    .where(eq(voters.id, voterId));
}

export async function trySendAccreditationEmail(
  email: string,
  electionName: string,
  link: string
): Promise<boolean> {
  try {
    await sendAccreditationEmail(email, electionName, link);
    return true;
  } catch (err) {
    console.error('Accreditation email failed for', email, err);
    return false;
  }
}

export async function trySendVotingLinkEmail(
  email: string,
  electionName: string,
  link: string
): Promise<boolean> {
  try {
    await sendVotingLinkEmail(email, electionName, link);
    return true;
  } catch (err) {
    console.error('Voting link email failed for', email, err);
    return false;
  }
}
