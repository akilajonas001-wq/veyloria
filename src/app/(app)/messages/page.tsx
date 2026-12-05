import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { presenceExpr } from "@/lib/permissions";
import { MessagesIndex, type ConversationItem } from "@/components/messages/messages-index";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Conversas" };

export default async function MessagesPage() {
  const user = await requireUser();

  const rows = await query<{
    id: string;
    name: string | null;
    image_url: string | null;
    is_group: boolean;
    updated_at: string;
    role: "owner" | "admin" | "member";
    muted_until: string | null;
    last_message: string | null;
    last_message_at: string | null;
    unread_count: number;
  }>(
    `SELECT c.id, c.name, c.image_url, c.is_group, c.updated_at,
            cm.role, cm.muted_until,
            (SELECT pm.content FROM private_messages pm
              WHERE pm.conversation_id = c.id AND pm.deleted_at IS NULL
              ORDER BY pm.seq DESC LIMIT 1) AS last_message,
            (SELECT pm.created_at FROM private_messages pm
              WHERE pm.conversation_id = c.id AND pm.deleted_at IS NULL
              ORDER BY pm.seq DESC LIMIT 1) AS last_message_at,
            (SELECT count(*) FROM private_messages pm
              WHERE pm.conversation_id = c.id AND pm.sender_id <> $1
                AND pm.deleted_at IS NULL AND pm.created_at > cm.last_read_at)::int AS unread_count
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id
      WHERE cm.user_id = $1 AND cm.left_at IS NULL AND cm.hidden_at IS NULL AND c.deleted_at IS NULL
      ORDER BY COALESCE(
        (SELECT pm.created_at FROM private_messages pm WHERE pm.conversation_id = c.id AND pm.deleted_at IS NULL ORDER BY pm.seq DESC LIMIT 1),
        c.updated_at
      ) DESC
      LIMIT 60`,
    [user.id]
  );

  const dmIds = rows.filter((row) => !row.is_group).map((row) => row.id);
  const others = dmIds.length
    ? await query<{
        conversation_id: string;
        id: string;
        username: string;
        avatar_url: string | null;
        avatar_framing: { x: number; y: number; zoom: number };
        frame_css_class: string | null;
        frame_image_url: string | null;
        presence: string;
      }>(
        `SELECT cm.conversation_id, u.id, u.username, p.avatar_url, p.avatar_framing,
                f.css_class AS frame_css_class, f.image_url AS frame_image_url,
                ${presenceExpr("u", "us")} AS presence
           FROM conversation_members cm
           JOIN users u ON u.id = cm.user_id
           JOIN profiles p ON p.user_id = u.id
           JOIN user_settings us ON us.user_id = u.id
           LEFT JOIN frames f ON f.id = p.equipped_frame_id
          WHERE cm.conversation_id = ANY($1::uuid[]) AND cm.user_id <> $2 AND cm.left_at IS NULL`,
        [dmIds, user.id]
      )
    : [];
  const otherMap = new Map(others.map((row) => [row.conversation_id, row]));

  const conversations: ConversationItem[] = rows.map((row) => {
    const other = otherMap.get(row.id);
    return {
      id: row.id,
      name: row.name,
      image_url: row.image_url,
      is_group: row.is_group,
      updated_at: new Date(row.updated_at).toISOString(),
      role: row.role,
      muted_until: row.muted_until ? new Date(row.muted_until).toISOString() : null,
      last_message: row.last_message,
      last_message_at: row.last_message_at ? new Date(row.last_message_at).toISOString() : null,
      unread_count: Number(row.unread_count ?? 0),
      other_username: other?.username ?? null,
      other_avatar: other?.avatar_url ?? null,
      other_id: other?.id ?? null,
      other_presence: other?.presence ?? null,
      other_framing: other?.avatar_framing ?? null,
      other_frame_css_class: other?.frame_css_class ?? null,
      other_frame_image_url: other?.frame_image_url ?? null,
    };
  });

  return <MessagesIndex conversations={conversations} />;
}
