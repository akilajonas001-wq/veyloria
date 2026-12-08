import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { getMembership } from "@/lib/permissions";

type Params = { params: Promise<{ id: string; messageId: string }> };

const schema = z.object({
  content: z.string().max(10000).optional(),
  highlight: z.boolean().optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id, messageId } = await params;
    const data = await parseBody(request, schema);
    const message = await one<{ id: string; author_id: string; deleted_at: string | null }>(
      "SELECT id, author_id, deleted_at FROM room_messages WHERE id = $1 AND room_id = $2",
      [messageId, id]
    );
    if (!message || message.deleted_at) return NextResponse.json({ error: "Mensagem não encontrada." }, { status: 404 });

    const membership = await getMembership(id, user.id);
    const staff = isStaff(user.global_role);
    if (!membership && !staff) return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });

    if (data.content !== undefined) {
      if (message.author_id !== user.id) {
        return NextResponse.json({ error: "Você só pode editar suas próprias mensagens." }, { status: 403 });
      }
      const content = cleanText(data.content, 10000);
      if (!content) return NextResponse.json({ error: "A mensagem não pode ficar vazia." }, { status: 422 });
      await query("UPDATE room_messages SET content = $1, edited_at = now() WHERE id = $2", [content, messageId]);
    }

    if (data.highlight !== undefined) {
      if (membership?.role !== "owner" && membership?.role !== "admin" && !staff) {
        return NextResponse.json({ error: "Apenas a administração pode destacar mensagens." }, { status: 403 });
      }
      await query("UPDATE room_messages SET is_highlighted = $1 WHERE id = $2", [data.highlight, messageId]);
    }

    await emitRoomEvent(id, "room:message_updated", { roomId: id, messageId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id, messageId } = await params;
    const message = await one<{ id: string; author_id: string }>(
      "SELECT id, author_id FROM room_messages WHERE id = $1 AND room_id = $2 AND deleted_at IS NULL",
      [messageId, id]
    );
    if (!message) return NextResponse.json({ error: "Mensagem não encontrada." }, { status: 404 });
    const membership = await getMembership(id, user.id);
    const staff = isStaff(user.global_role);
    if (!membership && !staff) return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
    const canDelete = message.author_id === user.id || membership?.role === "owner" || staff;
    if (!canDelete) {
      return NextResponse.json({ error: "Você não tem permissão para excluir esta mensagem." }, { status: 403 });
    }
    await query(
      "UPDATE room_messages SET deleted_at = now(), deleted_by = $1, content = '', image_url = NULL WHERE id = $2",
      [user.id, messageId]
    );
    await emitRoomEvent(id, "room:message_deleted", { roomId: id, messageId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
