import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, ApiError } from "@/lib/api";
import { query } from "@/lib/db";

const privacy = z.enum(["all", "friends", "nobody"]);

const schema = z.object({
  friendRequestsPrivacy: privacy.optional(),
  dmPrivacy: privacy.optional(),
  commentsPrivacy: privacy.optional(),
  friendsListPrivacy: privacy.optional(),
  onlinePrivacy: privacy.optional(),
  invitesPrivacy: privacy.optional(),
  profileDetailsPrivacy: privacy.optional(),
  presenceStatus: z.enum(["online", "away", "invisible"]).optional(),
  showReadReceipts: z.boolean().optional(),
  notifyFriendRequests: z.boolean().optional(),
  notifyRoomInvites: z.boolean().optional(),
  notifyProfileLikes: z.boolean().optional(),
  notifyCommentLikes: z.boolean().optional(),
  notifyComments: z.boolean().optional(),
  notifyPrivateMessages: z.boolean().optional(),
  notifyModeration: z.boolean().optional(),
  notifyRooms: z.boolean().optional(),
  notifyTitlesFrames: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  interfaceScale: z.coerce.number().int().min(85).max(120).optional(),
  profileSectionOrder: z
    .array(z.enum(["about", "sheets", "friends", "comments"]))
    .min(1)
    .max(4)
    .optional(),
}).strict();

const COLUMNS: Record<keyof z.infer<typeof schema>, string> = {
  friendRequestsPrivacy: "friend_requests_privacy",
  dmPrivacy: "dm_privacy",
  commentsPrivacy: "comments_privacy",
  friendsListPrivacy: "friends_list_privacy",
  onlinePrivacy: "online_privacy",
  invitesPrivacy: "invites_privacy",
  profileDetailsPrivacy: "profile_details_privacy",
  presenceStatus: "presence_status",
  showReadReceipts: "show_read_receipts",
  notifyFriendRequests: "notify_friend_requests",
  notifyRoomInvites: "notify_room_invites",
  notifyProfileLikes: "notify_profile_likes",
  notifyCommentLikes: "notify_comment_likes",
  notifyComments: "notify_comments",
  notifyPrivateMessages: "notify_private_messages",
  notifyModeration: "notify_moderation",
  notifyRooms: "notify_rooms",
  notifyTitlesFrames: "notify_titles_frames",
  reducedMotion: "reduced_motion",
  interfaceScale: "interface_scale",
  profileSectionOrder: "profile_section_order",
};

export async function PATCH(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    const fields: string[] = [];
    const values: unknown[] = [];
    let index = 1;

    for (const [key, column] of Object.entries(COLUMNS) as [keyof typeof COLUMNS, string][]) {
      const value = data[key];
      if (value === undefined) continue;
      if (key === "profileSectionOrder") {
        const order = value as string[];
        if (new Set(order).size !== order.length) {
          throw new ApiError(422, "A ordem das seções não pode conter repetições.");
        }
        fields.push(`${column} = $${index}`);
        values.push(JSON.stringify(order));
      } else {
        fields.push(`${column} = $${index}`);
        values.push(value);
      }
      index += 1;
    }

    if (!fields.length) return NextResponse.json({ ok: true });

    values.push(user.id);
    await query(
      `UPDATE user_settings SET ${fields.join(", ")}, updated_at = now() WHERE user_id = $${index}`,
      values
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
