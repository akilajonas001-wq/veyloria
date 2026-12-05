import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";
import { emitConversationEvent } from "@/lib/events";
import {
  getConversation,
  isConversationMuted,
  requireConversationMember,
} from "@/lib/conversations";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";
import type { PrivateMessage, StyledTitle } from "@/types";

type Params = { params: Promise<{ id: string }> };

type MessageRow = PrivateMessage & {
  titles?: StyledTitle[];
};

const postSchema = z.object({
  content: z.string().max(10000, "A mensagem é longa demais.").optional().default(""),
  imageUrl: z.string().max(500).nullable().optional(),
});

export async function GET(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    await getConversation(id);
    await requireConversationMember(id, user.id);

    const { searchParams } = new URL(request.url);
    const before = Number(searchParams.get("before") || "0");
    const limit = Math.min(60, Math.max(10, Number(searchParams.get("limit") || "40")));

    const rows = await query<MessageRow>(
      `SELECT pm.id, pm.seq::text, pm.conversation_id, pm.sender_id, pm.content,
              pm.image_url, pm.edited_at, pm.deleted_at, pm.created_at,
              u.username, p.rpg_name, p.avatar_url,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url
         FROM private_messages pm
         JOIN users u ON u.id = pm.sender_id
         JOIN profiles p ON p.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE pm.conversation_id = $1 ${before ? "AND pm.seq < $3" : ""}
        ORDER BY pm.seq DESC
        LIMIT $2`,
      before ? [id, limit + 1, before] : [id, limit + 1]
    );

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).reverse();
    const titleMap = await getEquippedTitlesForUsers(page.map((message) => message.sender_id));
    const messages = page.map((message) => ({
      ...message,
      content: message.deleted_at ? "" : message.content,
      image_url: message.deleted_at ? null : message.image_url,
      titles: titleMap.get(message.sender_id) ?? [],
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
    await getConversation(id);
    const membership = await requireConversationMember(id, user.id);
    const data = await parseBody(request, postSchema);
    const content = cleanText(data.content, 10000);
    if (!content && !data.imageUrl) {
      throw new ApiError(422, "Escreva uma mensagem ou envie uma imagem.");
    }
    if (data.imageUrl && !data.imageUrl.startsWith("/uploads/")) {
      throw new ApiError(422, "Endereço de imagem inválido.");
    }
    if (isConversationMuted(membership)) {
      throw new ApiError(
        403,
        `Você silenciou esta conversa até ${new Date(membership.muted_until as string).toLocaleString("pt-BR")}.`
      );
    }

    const message = await query<{ id: string; seq: string; created_at: string }>(
      `INSERT INTO private_messages (conversation_id, sender_id, content, image_url)
       VALUES ($1,$2,$3,$4)
       RETURNING id, seq::text, created_at`,
      [id, user.id, content, data.imageUrl || null]
    );
    await query("UPDATE conversations SET updated_at = now() WHERE id = $1", [id]);
    await query(
      "UPDATE conversation_members SET hidden_at = NULL, last_read_at = now() WHERE conversation_id = $1 AND user_id = $2",
      [id, user.id]
    );

    await emitConversationEvent(id, "conversation:message", {
      conversationId: id,
      messageId: message[0]?.id,
      senderId: user.id,
    });

    return NextResponse.json({ ok: true, message: message[0] }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
