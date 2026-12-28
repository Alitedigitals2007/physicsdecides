import { Req, Res } from '../lib/response';
import { db } from '../../lib/db';
import { withAuth } from '../lib/auth';
import { json, handleError, getBody } from '../lib/response';
import { notifications } from '../../db/schema';
import { eq, and, desc, count } from 'drizzle-orm';

export default async function handler(req: Req, res: Res) {
  try {
    await withAuth(
      req,
      res,
      ['platform_owner', 'election_officer', 'screening_officer'],
      async (user) => {
        const url = new URL(req.url!, `http://${req.headers.host}`);

        const unreadCount = async () => {
          const rows = await db
            .select({ count: count() })
            .from(notifications)
            .where(and(eq(notifications.user_id, user.id), eq(notifications.is_read, false)));
          return Number((rows as unknown as { count: number }[])?.[0]?.count ?? 0);
        };

        if (req.method === 'GET') {
          const rawLimit = Number(url.searchParams.get('limit') || 50);
          const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, rawLimit), 200) : 50;
          const onlyUnread = url.searchParams.get('unread') === '1';
          const conditions = [eq(notifications.user_id, user.id)];
          if (onlyUnread) conditions.push(eq(notifications.is_read, false));
          const rows = await db
            .select()
            .from(notifications)
            .where(and(...conditions))
            .orderBy(desc(notifications.created_at))
            .limit(limit);
          return json(res, 200, { notifications: rows, unread: await unreadCount() });
        }

        if (req.method === 'PATCH') {
          const body = await getBody(req);
          if (body.action === 'mark_all_read') {
            await db
              .update(notifications)
              .set({ is_read: true })
              .where(and(eq(notifications.user_id, user.id), eq(notifications.is_read, false)));
            return json(res, 200, { ok: true, unread: 0 });
          }
          const id = typeof body.id === 'string' ? body.id : '';
          if (!id) return json(res, 400, { error: 'id or action=mark_all_read required' });
          const isRead = body.is_read === false ? false : true;
          const [updated] = await db
            .update(notifications)
            .set({ is_read: isRead })
            .where(and(eq(notifications.id, id), eq(notifications.user_id, user.id)))
            .returning();
          if (!updated) return json(res, 404, { error: 'Notification not found' });
          return json(res, 200, { notification: updated, unread: await unreadCount() });
        }

        if (req.method === 'DELETE') {
          const pathParts = url.pathname.split('/').filter(Boolean);
          const id =
            (pathParts.length > 2 ? pathParts[pathParts.length - 1] : null) ||
            url.searchParams.get('id') ||
            '';
          if (!id) return json(res, 400, { error: 'Notification id required' });
          const [deleted] = await db
            .delete(notifications)
            .where(and(eq(notifications.id, id), eq(notifications.user_id, user.id)))
            .returning();
          if (!deleted) return json(res, 404, { error: 'Notification not found' });
          return json(res, 200, { ok: true, unread: await unreadCount() });
        }

        return json(res, 405, { error: 'Method not allowed' });
      }
    );
  } catch (error) {
    await handleError(res, error);
  }
}
