import { db as defaultDb } from './db';
import { elections } from '../db/schema';
import { eq } from 'drizzle-orm';

/**
 * Auto-transition election lifecycle based on the configured voting window.
 *
 *  - draft / campaign / accreditation  -> voting   when now is inside [starts_at, ends_at)
 *  - voting                            -> tally    when now is at/after ends_at
 *
 * Manual admin changes are respected: only the two transitions above are
 * automatic. An admin can still explicitly set any status via PATCH.
 */
export async function syncElectionLifecycle(
  database: typeof defaultDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const rows = await database.select().from(elections);
  const t = now.getTime();
  for (const el of rows) {
    const starts = el.starts_at ? new Date(el.starts_at).getTime() : null;
    const ends = el.ends_at ? new Date(el.ends_at).getTime() : null;
    if (starts === null && ends === null) continue;

    if (el.status === 'draft' || el.status === 'campaign' || el.status === 'accreditation') {
      const windowOpen = (starts === null || t >= starts) && (ends === null || t < ends);
      if (windowOpen) {
        await database
          .update(elections)
          .set({ status: 'voting', updated_at: new Date() })
          .where(eq(elections.id, el.id));
      }
    } else if (el.status === 'voting') {
      if (ends !== null && t >= ends) {
        await database
          .update(elections)
          .set({ status: 'tally', updated_at: new Date() })
          .where(eq(elections.id, el.id));
      }
    }
  }
}
