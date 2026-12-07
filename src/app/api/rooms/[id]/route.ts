import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { presenceExpr, requireRoomMember, requireRoomOwner } from "@/lib/permissions";
import { notifyRoomMembers } from "@/lib/notifications";
import { screenContent } from "@/lib/moderation";

const patchSchema = z.object({
  name: z.string().trim().min(3).max(60).optional(),
  description: z.string().max(1200).optional(),
  coverUrl: z.string().max(500).nullable().optional(),
  backgroundUrl: z.string().max(500).nullable().optional(),
  backgroundOverlay: z.coerce.number().int().min(0).max(90).optional(),
  backgroundPosition: z.enum(["center", "top", "bottom", "left", "right"]).optional(),
  isPrivate: z.boolean().optional(),
  joinPolicy: z.enum(["open", "request", "invite_only"]).optional(),
  maxMembers: z.coerce.number().int().min(2).max(500).optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    await requireRoomOwner(id, user.id);
    const data = await parseBody(request, patchSchema);

    const fields: string[] = [];
    const values: unknown[] = [];
    let index = 1;
    const add = (column: string, value: unknown) => {
      fields.push(`${column} = $${index}`);
      values.push(value);
      index += 1;
    };
    if (data.name !== undefined) add("name", cleanText(data.name, 60));
    if (data.description !== undefined) add("description", cleanText(data.description, 1200));
    if (data.coverUrl !== undefined) add("cover_url", data.coverUrl);
    if (data.backgroundUrl !== undefined) add("background_url", data.backgroundUrl);
    if (data.backgroundOverlay !== undefined) add("background_overlay", data.backgroundOverlay);
    if (data.backgroundPosition !== undefined) add("background_position", data.backgroundPosition);
    if (data.isPrivate !== undefined) {
      add("is_private", data.isPrivate);
      if (data.isPrivate) add("join_policy", "invite_only");
    }
    if (data.joinPolicy !== undefined) add("join_policy", data.joinPolicy);
    if (data.maxMembers !== undefined) add("max_members", data.maxMembers);
    if (!fields.length) return NextResponse.json({ ok: true });

    values.push(id);
    const updated = await query<{ name: string; description: string }>(
      `UPDATE rooms SET ${fields.join(", ")}, updated_at = now() WHERE id = $${index} AND deleted_at IS NULL RETURNING name, description`,
      values
    );
    if (!updated[0]) return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });

    if (data.name !== undefined || data.description !== undefined) {
      await screenContent({
        targetType: "room",
        targetId: id,
        name: updated[0].name,
        description: updated[0].description,
      }).catch((error) => console.error("Falha na triagem automática de sala.", error));
    }

    await emitRoomEvent(id, "room:updated", { roomId: id, by: user.id });
    await notifyRoomMembers(
      id,
      {
        actorId: user.id,
        type: "room_update",
        title: "Sala atualizada",
        body: `As informações de “${updated[0].name}” foram atualizadas.`,
        entityType: "room",
        entityId: id,
        force: true,
      },
      user.id
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const room = await requireRoomOwner(id, user.id);
    await notifyRoomMembers(
      id,
      {
        actorId: user.id,
        type: "room_deleted",
        title: "Sala encerrada",
        body: `A sala “${room.name}” foi excluída pelo proprietário.`,
        entityType: "room",
        entityId: id,
        force: true,
      },
      user.id
    );
    await query("UPDATE rooms SET deleted_at = now() WHERE id = $1", [id]);
    await emitRoomEvent(id, "room:deleted", { roomId: id, by: user.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const membership = await requireRoomMember(id, user.id);

    const room = await one<{
      id: string;
      public_id: string;
      invite_code: string;
      name: string;
      description: string;
      cover_url: string | null;
      background_url: string | null;
      background_overlay: number;
      background_position: string;
      is_private: boolean;
      join_policy: string;
      owner_id: string;
      max_members: number;
      member_count: number;
      created_at: string;
    }>(
      `SELECT r.id, r.public_id, r.invite_code, r.name, r.description, r.cover_url, r.background_url,
              r.background_overlay, r.background_position, r.is_private, r.join_policy, r.owner_id,
              r.max_members, r.created_at,
              (SELECT count(*) FROM room_members rm2 WHERE rm2.room_id = r.id)::int AS member_count
         FROM rooms r
        WHERE r.id = $1 AND r.deleted_at IS NULL`,
      [id]
    );
    if (!room) return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });

    const members = await query<{
      id: string;
      username: string;
      rpg_name: string | null;
      role: "owner" | "admin" | "member";
      avatar_url: string | null;
      avatar_framing: { x: number; y: number; zoom: number };
      frame_css_class: string | null;
      frame_image_url: string | null;
      presence: string;
      joined_at: string;
      muted_until: string | null;
    }>(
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
    );

    return NextResponse.json({
      room: { ...room, member_count: Number(room.member_count) },
      role: membership.role,
      members,
    });
  } catch (error) {
    return jsonError(error);
  }
}
