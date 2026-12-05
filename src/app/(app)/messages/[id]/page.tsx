import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { presenceExpr } from "@/lib/permissions";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";
import {
  ConversationView,
  type ChatConversation,
  type ChatMember,
  type ChatMessage,
  type ChatMembership,
} from "@/components/messages/conversation-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const conversation = await one<{ name: string | null; is_group: boolean }>(
    "SELECT name, is_group FROM conversations WHERE id = $1 LIMIT 1",
    [id]
  );
  return { title: conversation?.is_group ? conversation.name || "Grupo" : "Conversa" };
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;

  const conversation = await one<ChatConversation>(
    `SELECT id, name, image_url, is_group, created_by, created_at
       FROM conversations WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
    [id]
  );
  if (!conversation) notFound();

  const membership = await one<ChatMembership>(
    `SELECT role, muted_until, last_read_at FROM conversation_members
      WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [id, viewer.id]
  );
  if (!membership) notFound();

  const members = await query<ChatMember>(
    `SELECT u.id, u.username, cm.role, p.avatar_url, p.avatar_framing,
            f.css_class AS frame_css_class, f.image_url AS frame_image_url,
            ${presenceExpr("u", "us")} AS presence, cm.joined_at
       FROM conversation_members cm
       JOIN users u ON u.id = cm.user_id
       JOIN profiles p ON p.user_id = u.id
       JOIN user_settings us ON us.user_id = u.id
       LEFT JOIN frames f ON f.id = p.equipped_frame_id
      WHERE cm.conversation_id = $1 AND cm.left_at IS NULL
      ORDER BY CASE cm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username ASC`,
    [id]
  );

  const rows = await query<ChatMessage>(
    `SELECT pm.id, pm.seq::text, pm.sender_id, pm.content, pm.image_url,
            pm.edited_at, pm.deleted_at, pm.created_at,
            u.username, p.rpg_name, p.avatar_url,
            f.css_class AS frame_css_class, f.image_url AS frame_image_url
       FROM private_messages pm
       JOIN users u ON u.id = pm.sender_id
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN frames f ON f.id = p.equipped_frame_id
      WHERE pm.conversation_id = $1
      ORDER BY pm.seq DESC
      LIMIT 41`,
    [id]
  );

  const hasMore = rows.length > 40;
  const page = rows.slice(0, 40).reverse();
  const titleMap = await getEquippedTitlesForUsers(page.map((message) => message.sender_id));
  const messages: ChatMessage[] = page.map((message) => ({
    ...message,
    content: message.deleted_at ? "" : message.content,
    image_url: message.deleted_at ? null : message.image_url,
    titles: titleMap.get(message.sender_id) ?? [],
  }));

  return (
    <ConversationView
      conversation={{
        ...conversation,
        created_at: new Date(conversation.created_at).toISOString(),
      }}
      membership={{
        ...membership,
        muted_until: membership.muted_until ? new Date(membership.muted_until).toISOString() : null,
        last_read_at: new Date(membership.last_read_at).toISOString(),
      }}
      members={members.map((member) => ({ ...member, joined_at: new Date(member.joined_at).toISOString() }))}
      initialMessages={messages}
      initialHasMore={hasMore}
      currentUserId={viewer.id}
    />
  );
}
