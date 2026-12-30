import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { json, handleError, getBody } from '../lib/response';
import { complaints, voters, accreditationCredentials } from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });

    // Voter submits complaint (authenticated via credential or just email)
    const body = await getBody(req);
    const { election_id, title, description, category, email, name, credential } = body;

    if (!election_id || !title || !description) {
      return json(res, 400, { error: 'election_id, title and description are required' });
    }

    let voterId: string | null = null;
    let verifiedEmail = '';
    let verifiedName = '';

    // If credential provided, verify it
    if (credential) {
      const [cred] = await db
        .select({ voter_id: accreditationCredentials.voter_id, status: accreditationCredentials.status })
        .from(accreditationCredentials)
        .where(eq(accreditationCredentials.token, credential));
      if (!cred || cred.status !== 'used') {
        return json(res, 400, { error: 'Invalid or unused credential' });
      }
      const [voter] = await db
        .select({ id: voters.id, email: voters.email, full_name: voters.full_name })
        .from(voters)
        .where(eq(voters.id, cred.voter_id));
      if (voter) {
        voterId = voter.id;
        verifiedEmail = voter.email;
        verifiedName = voter.full_name;
      }
    } else if (email) {
      // Fallback: verify email exists in voters
      const [voter] = await db
        .select({ id: voters.id, email: voters.email, full_name: voters.full_name })
        .from(voters)
        .where(and(eq(voters.election_id, election_id), eq(voters.email, email)));
      if (voter) {
        voterId = voter.id;
        verifiedEmail = voter.email;
        verifiedName = voter.full_name;
      } else {
        // Anonymous complaint with provided email/name
        verifiedEmail = email;
        verifiedName = name || '';
      }
    } else {
      return json(res, 400, { error: 'Either credential or email is required' });
    }

    const [complaint] = await db
      .insert(complaints)
      .values({
        election_id,
        title,
        description,
        category: category || 'general',
        submitted_by: voterId, // nullable for anonymous
      })
      .returning();

    // Store email/name in metadata if anonymous
    if (!voterId) {
      // Could add a separate field or store in description
    }

    return json(res, 201, { complaint: { ...complaint, submitted_by_name: verifiedName, submitted_by_email: verifiedEmail } });
  } catch (error) {
    await handleError(res, error);
  }
}
