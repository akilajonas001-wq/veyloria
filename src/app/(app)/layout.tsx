import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [counts] = await Promise.all([
    one<{ notifications: string; messages: string; friend_requests: string }>(
      `SELECT
        (SELECT count(*) FROM notifications n
          WHERE n.user_id = $1 AND n.read_at IS NULL AND n.deleted_at IS NULL)::text AS notifications,
        (SELECT count(*) FROM private_messages pm
          JOIN conversation_members cm ON cm.conversation_id = pm.conversation_id
          WHERE cm.user_id = $1 AND cm.left_at IS NULL AND cm.hidden_at IS NULL
            AND pm.sender_id <> $1 AND pm.deleted_at IS NULL
            AND pm.created_at > cm.last_read_at)::text AS messages,
        (SELECT count(*) FROM friendships f
          WHERE f.addressee_id = $1 AND f.status = 'pending')::text AS friend_requests`,
      [user.id]
    ),
  ]);

  return (
    <AppShell
      user={user}
      counts={{
        notifications: Number(counts?.notifications ?? 0),
        messages: Number(counts?.messages ?? 0),
        friendRequests: Number(counts?.friend_requests ?? 0),
      }}
    >
      {children}
    </AppShell>
  );
}
