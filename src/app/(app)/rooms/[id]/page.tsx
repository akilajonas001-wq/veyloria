import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { getMembership, isBanned, isMuted, presenceExpr } from "@/lib/permissions";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";
import { isStaffRole } from "@/lib/utils";
import type { RoomRole } from "@/types";
import { RoomPreview } from "@/components/rooms/room-preview";
import {
  RoomView,
  type RoomDetail,
  type RoomMemberInfo,
  type RoomMessageInfo,
  type RoomModerationData,
  type RoomSheetInfo,
  type RoomSubroomInfo,
} from "@/components/rooms/room-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const room = await one<{ name: string }>("SELECT name FROM rooms WHERE id = $1 AND deleted_at IS NULL", [id]);
  return { title: room?.name ?? "Sala" };
}

export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ subroom?: string }>;
}) {
  const viewer = await requireUser();
  const { id } = await params;
  const { subroom: requestedSubroom } = await searchParams;

  const room = await one<RoomDetail & { member_count: number }>(
    `SELECT r.id, r.public_id, r.invite_code, r.name, r.description, r.cover_url, r.background_url,
            r.background_overlay, r.background_position, r.is_private, r.join_policy, r.owner_id,
            r.max_members, r.created_at, u.username AS owner_username, p.avatar_url AS owner_avatar,
            (SELECT count(*) FROM room_members rm2 WHERE rm2.room_id = r.id)::int AS member_count
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
       JOIN profiles p ON p.user_id = u.id
      WHERE r.id = $1 AND r.deleted_at IS NULL
      LIMIT 1`,
    [id]
  );
  if (!room) notFound();

  const normalizedRoom: RoomDetail = {
    ...room,
    member_count: Number(room.member_count),
    created_at: new Date(room.created_at).toISOString(),
  };

  const membership = await getMembership(id, viewer.id);
  const staff = isStaffRole(viewer.global_role);
  const observer = !membership && staff;

  if (!membership && !staff) {
    const ban = await isBanned(id, viewer.id);
    const pending = await one<{ id: string }>(
      "SELECT id FROM room_join_requests WHERE room_id = $1 AND user_id = $2 AND status = 'pending'",
      [id, viewer.id]
    );
    return <RoomPreview room={normalizedRoom} banned={Boolean(ban)} pending={Boolean(pending)} />;
  }

  // Para a equipe, a visão completa usa os mesmos poderes do proprietário.
  // Sem membership, o modo é de observação silenciosa.
  const effectiveRole: RoomRole = membership?.role ?? "owner";

  const [members, rows, favorite, mute, sheets, subrooms] = await Promise.all([
    query<RoomMemberInfo>(
      `SELECT u.id, u.username, p.rpg_name, rm.role, p.avatar_url, p.avatar_framing,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              ${presenceExpr("u", "us")} AS presence, rm.joined_at,
              (SELECT m.expires_at FROM room_mutes m
                WHERE m.room_id = rm.room_id AND m.user_id = rm.user_id
                  AND m.lifted_at IS NULL AND m.expires_at > now()
                ORDER BY m.expires_at DESC LIMIT 1) AS muted_until
         FROM room_members rm
         JOIN users u ON u.id = rm.user_id
         JOIN profiles p ON p.user_id = u.id
         JOIN user_settings us ON us.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE rm.room_id = $1
        ORDER BY CASE rm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username ASC`,
      [id]
    ),
    query<RoomMessageInfo>(
      `SELECT m.id, m.seq::text, m.room_id, m.subroom_id, m.author_id, m.content, m.kind, m.image_url,
              m.is_highlighted, m.edited_at, m.deleted_at, m.created_at,
              u.username, p.rpg_name, p.avatar_url,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              COALESCE(rm.role, 'member') AS role
         FROM room_messages m
         JOIN users u ON u.id = m.author_id
         JOIN profiles p ON p.user_id = u.id
         LEFT JOIN room_members rm ON rm.room_id = m.room_id AND rm.user_id = m.author_id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE m.room_id = $1 AND m.subroom_id IS NULL
        ORDER BY m.seq DESC
        LIMIT 41`,
      [id]
    ),
    one<{ id: string }>(
      "SELECT 1 AS id FROM favorites WHERE user_id = $1 AND target_type = 'room' AND target_id = $2",
      [viewer.id, id]
    ),
    membership ? isMuted(id, viewer.id) : Promise.resolve(null),
    query<RoomSheetInfo>(
      `SELECT s.id, s.user_id, s.room_id, s.name, s.is_default, s.data, s.content,
              s.image_url, s.background_url, s.updated_at,
              u.username, p.avatar_url, p.rpg_name
         FROM rpg_sheets s
         JOIN users u ON u.id = s.user_id
         JOIN profiles p ON p.user_id = u.id
        WHERE s.deleted_at IS NULL
          AND (
            s.room_id = $1
            OR (s.room_id IS NULL AND EXISTS (
              SELECT 1 FROM room_members rm WHERE rm.room_id = $1 AND rm.user_id = s.user_id
            ))
          )
        ORDER BY s.is_default DESC, s.updated_at DESC
        LIMIT 120`,
      [id]
    ),
    query<RoomSubroomInfo>(
      `SELECT s.id, s.room_id, s.name, s.description, s.image_url, s.cover_url, s.status,
              s.created_by, u.username AS created_by_username, s.reviewed_at,
              s.rejection_reason, s.created_at
         FROM room_subrooms s
         JOIN users u ON u.id = s.created_by
        WHERE s.room_id = $1
          AND s.deleted_at IS NULL
          AND (
            s.status = 'active'
            OR (s.status = 'pending' AND ($3::boolean OR s.created_by = $2))
            OR (s.status = 'rejected' AND s.created_by = $2)
          )
        ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
                 s.created_at ASC`,
      [id, viewer.id, effectiveRole === "owner"]
    ),
  ]);

  const canModerate = effectiveRole === "owner" || effectiveRole === "admin" || staff;

  let moderation: RoomModerationData | null = null;
  if (canModerate) {
    const [warnings, mutes, bans, logs, joinRequests] = await Promise.all([
      query<RoomModerationData["warnings"][number]>(
        `SELECT w.id, w.reason, w.created_at, w.revoked_at, w.revoked_reason,
                a.username AS admin_username, t.username AS target_username, w.admin_id, w.target_id
           FROM moderation_warnings w
           JOIN users a ON a.id = w.admin_id JOIN users t ON t.id = w.target_id
          WHERE w.room_id = $1 ORDER BY w.created_at DESC LIMIT 200`,
        [id]
      ),
      query<RoomModerationData["mutes"][number]>(
        `SELECT m.id, m.user_id, m.expires_at, m.created_at, m.reason,
                u.username AS target_username, a.username AS muted_by_username
           FROM room_mutes m JOIN users u ON u.id = m.user_id JOIN users a ON a.id = m.muted_by
          WHERE m.room_id = $1 AND m.lifted_at IS NULL AND m.expires_at > now()
          ORDER BY m.expires_at DESC`,
        [id]
      ),
      query<RoomModerationData["bans"][number]>(
        `SELECT b.id, b.reason, b.created_at, b.expires_at, b.lifted_at,
                u.username AS target_username, a.username AS banned_by_username, b.user_id
           FROM room_bans b JOIN users u ON u.id = b.user_id JOIN users a ON a.id = b.banned_by
          WHERE b.room_id = $1 AND b.lifted_at IS NULL ORDER BY b.created_at DESC`,
        [id]
      ),
      query<RoomModerationData["logs"][number]>(
        `SELECT l.id::text, l.action, l.created_at, l.details,
                a.username AS actor_username, t.username AS target_username
           FROM moderation_logs l
           LEFT JOIN users a ON a.id = l.actor_id
           LEFT JOIN users t ON t.id = l.target_id
          WHERE l.room_id = $1 ORDER BY l.created_at DESC LIMIT 100`,
        [id]
      ),
      query<RoomModerationData["joinRequests"][number]>(
        `SELECT j.id, j.created_at, j.status, u.username, u.id AS user_id, p.avatar_url
           FROM room_join_requests j
           JOIN users u ON u.id = j.user_id
           JOIN profiles p ON p.user_id = u.id
          WHERE j.room_id = $1 AND j.status = 'pending'
          ORDER BY j.created_at ASC`,
        [id]
      ),
    ]);
    moderation = { warnings, mutes, bans, logs, joinRequests };
  }

  const hasMore = rows.length > 40;
  const page = rows.slice(0, 40).reverse();
  const initialSubroomId =
    requestedSubroom && subrooms.some((item) => item.id === requestedSubroom && item.status === "active")
      ? requestedSubroom
      : null;
  const titleMap = await getEquippedTitlesForUsers(page.map((message) => message.author_id));
  const messages: RoomMessageInfo[] = page.map((message) => ({
    ...message,
    content: message.deleted_at ? "" : message.content,
    image_url: message.deleted_at ? null : message.image_url,
    titles: titleMap.get(message.author_id) ?? [],
  }));

  return (
    <RoomView
      room={normalizedRoom}
      role={effectiveRole}
      isStaff={staff}
      isObserver={observer}
      currentUserId={viewer.id}
      initialMembers={members.map((member) => ({
        ...member,
        joined_at: new Date(member.joined_at).toISOString(),
        muted_until: member.muted_until ? new Date(member.muted_until).toISOString() : null,
      }))}
      initialMessages={messages}
      initialHasMore={hasMore}
      initialFavorite={Boolean(favorite)}
      mutedUntil={mute ? new Date(mute.expires_at).toISOString() : null}
      initialModeration={moderation}
      initialSheets={sheets.map((sheet) => ({
        ...sheet,
        updated_at: new Date(sheet.updated_at).toISOString(),
      }))}
      initialSubrooms={subrooms.map((subroom) => ({
        ...subroom,
        reviewed_at: subroom.reviewed_at ? new Date(subroom.reviewed_at).toISOString() : null,
        created_at: new Date(subroom.created_at).toISOString(),
      }))}
      initialSubroomId={initialSubroomId}
    />
  );
}
