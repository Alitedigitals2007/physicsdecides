import { createHash, createHmac, randomBytes } from 'node:crypto';

export function generateSecureToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function expiresInMinutes(minutes: number): Date {
  return new Date(Date.now() + minutes * 60 * 1000);
}

/**
 * Derive a stable, voter-specific voting-link token. Deriving the token means
 * the raw credential never has to be stored beside the voter record: only its
 * hash is kept in the anonymous voting credential table. Resending a voting
 * link reproduces the same token without creating a second valid credential.
 */
export function deriveVotingToken(
  voterId: string,
  electionId: string,
  secret: string = process.env.VOTING_LINK_SECRET ||
    process.env.SESSION_SECRET ||
    'electionary-dev-voting-link-secret'
): string {
  return createHmac('sha256', secret)
    .update(`voting-link:${electionId}:${voterId}`)
    .digest('hex');
}
