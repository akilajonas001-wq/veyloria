import { ApiError } from "@/lib/api";
import { one } from "@/lib/db";

export type ConversationRow = {
  id: string;
  name: string | null;
  image_url: string | null;
  is_group: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ConversationMembership = {
  role: "owner" | "admin" | "member";
  muted_until: string | null;
  hidden_at: string | null;
  left_at: string | null;
  last_read_at: string;
};

export async function getConversation(conversationId: string) {
  const conversation = await one<ConversationRow>(
    `SELECT id, name, image_url, is_group, created_by, created_at, updated_at, deleted_at
       FROM conversations WHERE id = $1 LIMIT 1`,
    [conversationId]
  );
  if (!conversation || conversation.deleted_at) throw new ApiError(404, "Conversa não encontrada.");
  return conversation;
}

export async function getConversationMembership(conversationId: string, userId: string) {
  return one<ConversationMembership>(
    `SELECT role, muted_until, hidden_at, left_at, last_read_at
       FROM conversation_members WHERE conversation_id = $1 AND user_id = $2`,
    [conversationId, userId]
  );
}

export async function requireConversationMember(conversationId: string, userId: string) {
  const membership = await getConversationMembership(conversationId, userId);
  if (!membership || membership.left_at) throw new ApiError(403, "Você não participa desta conversa.");
  return membership;
}

export function isConversationMuted(membership: ConversationMembership) {
  return Boolean(membership.muted_until && new Date(membership.muted_until).getTime() > Date.now());
}
