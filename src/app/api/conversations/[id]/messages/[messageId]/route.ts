import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { emitConversationEvent } from "@/lib/events";
import { requireConversationMember } from "@/lib/conversations";

type Params = { params: Promise<{ id: string; messageId: string }> };

const schema = z.object({
  content: z.string().max(10000).optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id, messageId } = await params;
    await requireConversationMember(id, user.id);
    const data = await parseBody(request, schema);
    if (data.content === undefined) throw new ApiError(422, "Nada para atualizar.");

    const message = await one<{ id: string; sender_id: string; deleted_at: string | null }>(
      "SELECT id, sender_id, deleted_at FROM private_messages WHERE id = $1 AND conversation_id = $2",
      [messageId, id]
    );
    if (!message || message.deleted_at) throw new ApiError(404, "Mensagem não encontrada.");
    if (message.sender_id !== user.id) throw new ApiError(403, "Você só pode editar suas próprias mensagens.");

    const content = cleanText(data.content, 10000);
    if (!content) throw new ApiError(422, "A mensagem não pode ficar vazia.");

    await query("UPDATE private_messages SET content = $1, edited_at = now() WHERE id = $2", [content, messageId]);
    await emitConversationEvent(id, "conversation:message_updated", { conversationId: id, messageId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id, messageId } = await params;
    const membership = await requireConversationMember(id, user.id);

    const message = await one<{ id: string; sender_id: string }>(
      "SELECT id, sender_id FROM private_messages WHERE id = $1 AND conversation_id = $2 AND deleted_at IS NULL",
      [messageId, id]
    );
    if (!message) throw new ApiError(404, "Mensagem não encontrada.");

    const canDelete =
      message.sender_id === user.id || membership.role === "owner" || membership.role === "admin";
    if (!canDelete) throw new ApiError(403, "Você não tem permissão para excluir esta mensagem.");

    await query(
      `UPDATE private_messages
          SET deleted_at = now(), deleted_by = $1, content = '', image_url = NULL
        WHERE id = $2`,
      [user.id, messageId]
    );
    await emitConversationEvent(id, "conversation:message_deleted", { conversationId: id, messageId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
