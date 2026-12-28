import { db } from './db';
import { notifications, platformUsers } from '../db/schema';
import { and, eq, inArray } from 'drizzle-orm';

export type NotificationRole = 'platform_owner' | 'election_officer' | 'screening_officer';

export interface NotificationInput {
  title: string;
  message: string;
  type: string;
}

export async function notifyUser(userId: string, input: NotificationInput) {
  if (!userId) return;
  try {
    await db.insert(notifications).values({
      user_id: userId,
      title: input.title,
      message: input.message,
      type: input.type,
    });
  } catch (err) {
    console.error('Failed to create notification', err);
  }
}

export async function notifyRoles(
  roles: NotificationRole[],
  input: NotificationInput,
  options: { excludeUserId?: string } = {}
) {
  try {
    const users = await db
      .select({ id: platformUsers.id })
      .from(platformUsers)
      .where(
        and(
          inArray(platformUsers.role, roles),
          eq(platformUsers.is_active, true)
        )
      );
    for (const u of users) {
      if (options.excludeUserId && u.id === options.excludeUserId) continue;
      await db.insert(notifications).values({
        user_id: u.id,
        title: input.title,
        message: input.message,
        type: input.type,
      });
    }
  } catch (err) {
    console.error('Failed to broadcast notification', err);
  }
}
