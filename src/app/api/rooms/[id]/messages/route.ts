import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { getMembership, isMuted, requireRoomMember } from "@/lib/permissions";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";

type Params = { params: Promise<{ id: string }> };

type MessageRow = {
  id: string;
  seq: string;
  room_id: string;
  subroom_id: string | null;
  author_id: string;
  content: string;
  kind: "text" | "ic" | "ooc" | "system";
  image_url: string | null;
  is_highlighted: boolean;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  role: "owner" | "admin" | "member";
};

const postSchema = z.object({
  content: z.string().max(10000, "A mensagem é longa demais.").optional().default(""),
  kind: z.enum(["text", "ic", "ooc"]).optional().default("text"),
  imageUrl: z.string().max(500).nullable().optional(),
  subroomId: z.string().uuid().nullable().optional(),
});

async function requireActiveSubroom(roomId: string, subroomId: string | null | undefined) {
  if (!subroomId) return null;
  const subroom = await one<{ id: string }>(
    "SELECT id FROM room_subrooms WHERE id = $1 AND room_id = $2 AND status = 'active' AND deleted_at IS NULL",
    [subroomId, roomId]
  );
  if (!subroom) throw new ApiError(404, "Sub-sala não encontrada.");
  return subroom.id;
}

export async function GET(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const membership = await getMembership(id, user.id);
    if (!membership && !isStaff(user.global_role)) {
      throw new ApiError(403, "Você não participa desta sala.");
    }
    const { searchParams } = new URL(request.url);
    const before = Number(searchParams.get("before") || "0");
    const limit = Math.min(60, Math.max(10, Number(searchParams.get("limit") || "40")));
    const subroomId = searchParams.get("subroomId");
    await requireActiveSubroom(id, subroomId);

    const values: unknown[] = [id];
    const conditions = ["m.room_id = $1"];
    if (subroomId) {
      values.push(subroomId);
      conditions.push(`m.subroom_id = $${values.length}`);
    } else {
      conditions.push("m.subroom_id IS NULL");
    }
    if (before) {
      values.push(before);
      conditions.push(`m.seq < $${values.length}`);
    }
    values.push(limit + 1);
    const limitIndex = values.length;

    const rows = await query<MessageRow>(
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
        WHERE ${conditions.join(" AND ")}
        ORDER BY m.seq DESC
        LIMIT $${limitIndex}`,
      values
    );

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).reverse();
    const titleMap = await getEquippedTitlesForUsers(page.map((m) => m.author_id));
    const messages = page.map((m) => ({
      ...m,
      content: m.deleted_at ? "" : m.content,
      image_url: m.deleted_at ? null : m.image_url,
      titles: titleMap.get(m.author_id) ?? [],
    }));

    return NextResponse.json({ messages, hasMore });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    await requireRoomMember(id, user.id);
    const data = await parseBody(request, postSchema);
    const content = cleanText(data.content, 10000);
    if (!content && !data.imageUrl) return NextResponse.json({ error: "Escreva uma mensagem ou envie uma imagem." }, { status: 422 });
    if (data.imageUrl && !data.imageUrl.startsWith("/uploads/")) {
      return NextResponse.json({ error: "Endereço de imagem inválido." }, { status: 422 });
    }
    const subroomId = await requireActiveSubroom(id, data.subroomId);
    const mute = await isMuted(id, user.id);
    if (mute) {
      return NextResponse.json(
        { error: `Você está silenciado até ${new Date(mute.expires_at).toLocaleString("pt-BR")}.` },
        { status: 403 }
      );
    }

    const message = await one<{ id: string; seq: string; created_at: string }>(
      `INSERT INTO room_messages (room_id, subroom_id, author_id, content, kind, image_url)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, seq::text, created_at`,
      [id, subroomId, user.id, content, data.kind, data.imageUrl || null]
    );
    await query("UPDATE rooms SET last_activity_at = now() WHERE id = $1", [id]);
    await emitRoomEvent(id, "room:message", {
      roomId: id,
      subroomId,
      messageId: message?.id,
      authorId: user.id,
    });
    return NextResponse.json({ ok: true, message }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
