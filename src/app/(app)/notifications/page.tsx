import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { isStaffRole } from "@/lib/utils";
import { NotificationsView, type NotificationItem } from "@/components/notifications/notifications-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificationsPage() {
  const user = await requireUser();

  const rows = await query<{
    id: string;
    actor_id: string | null;
    type: string;
    title: string;
    body: string | null;
    entity_type: string | null;
    entity_id: string | null;
    data: Record<string, unknown>;
    read_at: string | null;
    created_at: string;
    actor_username: string | null;
    actor_avatar: string | null;
  }>(
    `SELECT n.id::text, n.actor_id, n.type, n.title, n.body, n.entity_type, n.entity_id,
            n.data, n.read_at, n.created_at,
            a.username AS actor_username, p.avatar_url AS actor_avatar
       FROM notifications n
       LEFT JOIN users a ON a.id = n.actor_id
       LEFT JOIN profiles p ON p.user_id = a.id
      WHERE n.user_id = $1 AND n.deleted_at IS NULL
      ORDER BY n.created_at DESC
      LIMIT 100`,
    [user.id]
  );

  const notifications: NotificationItem[] = rows.map((row) => ({
    ...row,
    data: (row.data ?? {}) as Record<string, unknown>,
    read_at: row.read_at ? new Date(row.read_at).toISOString() : null,
    created_at: new Date(row.created_at).toISOString(),
  }));

  return <NotificationsView notifications={notifications} isStaff={isStaffRole(user.global_role)} />;
}
