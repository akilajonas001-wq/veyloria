import { one, query } from "@/lib/db";
import { ApiError } from "@/lib/api";
import type { AuthUser } from "@/types";

export async function getRoom(roomId: string) {
  const room = await one<{
    id: string;
    name: string;
    owner_id: string;
    is_private: boolean;
    join_policy: string;
    deleted_at: string | null;
  }>(
    `SELECT id, name, owner_id, is_private, join_policy, deleted_at
       FROM rooms WHERE id = $1 LIMIT 1`,
    [roomId]
  );
  if (!room || room.deleted_at) throw new ApiError(404, "Sala não encontrada.");
  return room;
}

export async function getMembership(roomId: string, userId: string) {
  return one<{ role: "owner" | "admin" | "member"; joined_at: string }>(
    "SELECT role, joined_at FROM room_members WHERE room_id = $1 AND user_id = $2",
    [roomId, userId]
  );
}

export async function requireRoomMember(roomId: string, userId: string) {
  const membership = await getMembership(roomId, userId);
  if (!membership) throw new ApiError(403, "Você não participa desta sala.");
  return membership;
}

export async function requireRoomAdmin(roomId: string, userId: string) {
  const membership = await requireRoomMember(roomId, userId);
  if (membership.role !== "owner" && membership.role !== "admin") {
    throw new ApiError(403, "Apenas administradores da sala podem fazer isso.");
  }
  return membership;
}

export async function requireRoomOwner(roomId: string, userId: string) {
  const room = await getRoom(roomId);
  if (room.owner_id !== userId) throw new ApiError(403, "Apenas o proprietário da sala pode fazer isso.");
  return room;
}

export async function isBanned(roomId: string, userId: string) {
  const ban = await one<{ id: string; expires_at: string | null }>(
    `SELECT id, expires_at FROM room_bans
      WHERE room_id = $1 AND user_id = $2 AND lifted_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())
      ORDER BY created_at DESC LIMIT 1`,
    [roomId, userId]
  );
  return ban;
}

export async function isMuted(roomId: string, userId: string) {
  await query(
    `UPDATE room_mutes SET lifted_at = now()
      WHERE room_id = $1 AND user_id = $2 AND lifted_at IS NULL AND expires_at <= now()`,
    [roomId, userId]
  );
  return one<{ id: string; expires_at: string }>(
    `SELECT id, expires_at FROM room_mutes
      WHERE room_id = $1 AND user_id = $2 AND lifted_at IS NULL AND expires_at > now()
      ORDER BY expires_at DESC LIMIT 1`,
    [roomId, userId]
  );
}

export async function areBlocked(a: string, b: string) {
  const row = await one(
    `SELECT 1 FROM user_blocks
      WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)
      LIMIT 1`,
    [a, b]
  );
  return Boolean(row);
}

export async function isFriend(a: string, b: string) {
  const row = await one(
    `SELECT 1 FROM friendships
      WHERE status = 'accepted'
        AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))
      LIMIT 1`,
    [a, b]
  );
  return Boolean(row);
}

export async function getSettings(userId: string) {
  return one<Record<string, string | boolean | number>>("SELECT * FROM user_settings WHERE user_id = $1", [userId]);
}

export function privacyAllows(privacy: string | undefined, viewerId: string, ownerId: string, friend: boolean) {
  if (viewerId === ownerId) return true;
  if (!privacy || privacy === "all") return true;
  if (privacy === "friends") return friend;
  return false;
}

export async function assertCanDm(actor: AuthUser, targetId: string) {
  if (actor.id === targetId) throw new ApiError(400, "Você não pode conversar consigo mesmo.");
  if (await areBlocked(actor.id, targetId)) throw new ApiError(403, "Não é possível iniciar esta conversa.");
  const settings = await getSettings(targetId);
  if (!settings) throw new ApiError(404, "Usuário não encontrado.");
  const friend = await isFriend(actor.id, targetId);
  if (!privacyAllows(settings.dm_privacy as string, actor.id, targetId, friend)) {
    throw new ApiError(403, "Este usuário não aceita mensagens privadas no momento.");
  }
}

export async function assertCanFriendRequest(actor: AuthUser, targetId: string) {
  if (actor.id === targetId) throw new ApiError(400, "Você não pode adicionar a si mesmo.");
  if (await areBlocked(actor.id, targetId)) throw new ApiError(403, "Não é possível enviar solicitação a este usuário.");
  const target = await one<{ status: string }>("SELECT status FROM users WHERE id = $1", [targetId]);
  if (!target || target.status !== "active") throw new ApiError(404, "Usuário não encontrado.");
  const settings = await getSettings(targetId);
  const friend = await isFriend(actor.id, targetId);
  if (!privacyAllows(settings?.friend_requests_privacy as string, actor.id, targetId, friend)) {
    throw new ApiError(403, "Este usuário não aceita novas solicitações de amizade.");
  }
}

export async function assertCanComment(actor: AuthUser, profileUserId: string) {
  if (await areBlocked(actor.id, profileUserId)) throw new ApiError(403, "Não é possível comentar neste perfil.");
  const settings = await getSettings(profileUserId);
  if (!settings) throw new ApiError(404, "Perfil não encontrado.");
  const friend = await isFriend(actor.id, profileUserId);
  if (!privacyAllows(settings.comments_privacy as string, actor.id, profileUserId, friend)) {
    throw new ApiError(403, "Este perfil não aceita comentários no momento.");
  }
}

export async function assertCanInvite(actor: AuthUser, targetId: string) {
  if (await areBlocked(actor.id, targetId)) throw new ApiError(403, "Não é possível convidar este usuário.");
  const settings = await getSettings(targetId);
  if (!settings) throw new ApiError(404, "Usuário não encontrado.");
  const friend = await isFriend(actor.id, targetId);
  if (!privacyAllows(settings.invites_privacy as string, actor.id, targetId, friend)) {
    throw new ApiError(403, "Este usuário não aceita convites de sala no momento.");
  }
}

export function presenceExpr(alias = "u", settingsAlias = "us") {
  return `CASE
    WHEN ${settingsAlias}.presence_status = 'invisible' THEN 'invisible'
    WHEN ${settingsAlias}.online_privacy = 'nobody' THEN 'offline'
    WHEN ${alias}.last_seen_at > now() - interval '2 minutes'
      AND ${settingsAlias}.presence_status = 'online' THEN 'online'
    WHEN ${alias}.last_seen_at > now() - interval '2 minutes'
      AND ${settingsAlias}.presence_status = 'away' THEN 'away'
    WHEN ${alias}.last_seen_at > now() - interval '15 minutes' THEN 'away'
    ELSE 'offline' END`;
}
