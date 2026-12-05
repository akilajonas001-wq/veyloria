import { one, query } from "@/lib/db";
import { emitEvent } from "@/lib/events";

const SETTING_BY_TYPE: Record<string, string> = {
  friend_request: "notify_friend_requests",
  friend_accept: "notify_friend_requests",
  room_invite: "notify_room_invites",
  room_join_request: "notify_rooms",
  room_approved: "notify_rooms",
  room_join_rejected: "notify_rooms",
  room_subroom_request: "notify_rooms",
  room_subroom_approved: "notify_rooms",
  room_subroom_rejected: "notify_rooms",
  profile_like: "notify_profile_likes",
  comment: "notify_comments",
  comment_like: "notify_comment_likes",
  dm_message: "notify_private_messages",
  moderation: "notify_moderation",
  title_grant: "notify_titles_frames",
  frame_grant: "notify_titles_frames",
  report_update: "notify_moderation",
};

export async function createNotification(input: {
  userId: string;
  actorId?: string | null;
  type: string;
  title: string;
  body?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  data?: Record<string, unknown>;
  force?: boolean;
}) {
  if (input.actorId === input.userId) return null;

  if (!input.force) {
    const setting = SETTING_BY_TYPE[input.type];
    if (setting) {
      const row = await one<Record<string, boolean>>(`SELECT ${setting} AS enabled FROM user_settings WHERE user_id = $1`, [input.userId]);
      if (row && row.enabled === false) return null;
    }
  }

  const notification = await one<{ id: string }>(
    `INSERT INTO notifications (user_id, actor_id, type, title, body, entity_type, entity_id, data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [
      input.userId,
      input.actorId ?? null,
      input.type,
      input.title,
      input.body ?? null,
      input.entityType ?? null,
      input.entityId ?? null,
      JSON.stringify(input.data ?? {}),
    ]
  );

  if (notification) {
    await emitEvent({
      userId: input.userId,
      type: "notification",
      payload: { notificationId: notification.id, kind: input.type },
    });
  }
  return notification?.id ?? null;
}

export async function notifyRoomMembers(
  roomId: string,
  input: Omit<Parameters<typeof createNotification>[0], "userId">,
  excludeUserId?: string
) {
  const members = await query<{ user_id: string }>(
    "SELECT user_id FROM room_members WHERE room_id = $1 AND ($2::uuid IS NULL OR user_id <> $2)",
    [roomId, excludeUserId ?? null]
  );
  await Promise.all(
    members.map((member) => createNotification({ ...input, userId: member.user_id }))
  );
}
