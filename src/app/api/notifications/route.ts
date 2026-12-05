import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";
import type { NotificationRow } from "@/types";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("markRead"), id: z.string().regex(/^\d+$/) }),
  z.object({ action: z.literal("markAll") }),
  z.object({ action: z.literal("delete"), id: z.string().regex(/^\d+$/) }),
  z.object({ action: z.literal("clear") }),
]);

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const filter = searchParams.get("filter") || "all";
    const conditions = ["n.user_id = $1", "n.deleted_at IS NULL"];
    const params: unknown[] = [user.id];
    if (filter === "unread") conditions.push("n.read_at IS NULL");
    if (["friends", "rooms", "social", "moderation", "system"].includes(filter)) {
      const types =
        filter === "friends" ? ["friend_request", "friend_accept"] :
        filter === "rooms" ? ["room_invite", "room_invite_accepted", "room_invite_declined", "room_join_request", "room_approved", "room_join_rejected", "room_update", "room_deleted", "room_join"] :
        filter === "social" ? ["profile_like", "comment", "comment_like"] :
        filter === "moderation" ? ["moderation", "report_update"] :
        ["system", "title_grant", "frame_grant"];
      params.push(types);
      conditions.push(`n.type = ANY($${params.length}::text[])`);
    }

    const notifications = await query<NotificationRow>(
      `SELECT n.id::text, n.user_id, n.actor_id, n.type, n.title, n.body, n.entity_type, n.entity_id,
              n.data, n.read_at, n.created_at,
              a.username AS actor_username, p.avatar_url AS actor_avatar
         FROM notifications n
         LEFT JOIN users a ON a.id = n.actor_id
         LEFT JOIN profiles p ON p.user_id = a.id
        WHERE ${conditions.join(" AND ")}
        ORDER BY n.created_at DESC
        LIMIT 100`,
      params
    );

    return NextResponse.json({ notifications });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "markRead") {
      await query("UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2 AND read_at IS NULL", [data.id, user.id]);
    } else if (data.action === "markAll") {
      await query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL AND deleted_at IS NULL", [user.id]);
    } else if (data.action === "delete") {
      await query("UPDATE notifications SET deleted_at = now() WHERE id = $1 AND user_id = $2", [data.id, user.id]);
    } else if (data.action === "clear") {
      await query("UPDATE notifications SET deleted_at = now() WHERE user_id = $1 AND deleted_at IS NULL", [user.id]);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
