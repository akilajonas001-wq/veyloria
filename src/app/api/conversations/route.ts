import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, jsonError, parseBody, requireApiUser, ApiError } from "@/lib/api";
import { query, transaction } from "@/lib/db";
import { assertCanDm, areBlocked, presenceExpr } from "@/lib/permissions";
import { emitConversationEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { screenContent } from "@/lib/moderation";
import type { ConversationSummary } from "@/types";

const schema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("dm"), userId: z.string().uuid() }),
  z.object({
    mode: z.literal("group"),
    name: z.string().trim().min(2, "Dê um nome ao grupo.").max(80),
    userIds: z.array(z.string().uuid()).min(1, "Escolha ao menos um participante.").max(4, "Um grupo pode ter no máximo 5 pessoas, incluindo você."),
    imageUrl: z.string().max(500).nullable().optional(),
  }),
]);

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const filter = searchParams.get("filter") || "all";

    const conditions = ["cm.user_id = $1", "cm.left_at IS NULL", "cm.hidden_at IS NULL", "c.deleted_at IS NULL"];
    if (filter === "groups") conditions.push("c.is_group = true");
    if (filter === "dms") conditions.push("c.is_group = false");

    const rows = await query<ConversationSummary>(
      `SELECT c.id, c.name, c.image_url, c.is_group, c.created_by, c.updated_at,
              cm.role, cm.muted_until,
              (SELECT pm.content FROM private_messages pm
                WHERE pm.conversation_id = c.id AND pm.deleted_at IS NULL
                ORDER BY pm.seq DESC LIMIT 1) AS last_message,
              (SELECT pm.created_at FROM private_messages pm
                WHERE pm.conversation_id = c.id AND pm.deleted_at IS NULL
                ORDER BY pm.seq DESC LIMIT 1) AS last_message_at,
              (SELECT count(*) FROM private_messages pm
                WHERE pm.conversation_id = c.id AND pm.sender_id <> $1
                  AND pm.deleted_at IS NULL AND pm.created_at > cm.last_read_at)::int AS unread_count
         FROM conversations c
         JOIN conversation_members cm ON cm.conversation_id = c.id
        WHERE ${conditions.join(" AND ")}
        ORDER BY COALESCE(
          (SELECT pm.created_at FROM private_messages pm WHERE pm.conversation_id = c.id AND pm.deleted_at IS NULL ORDER BY pm.seq DESC LIMIT 1),
          c.updated_at
        ) DESC
        LIMIT 60`,
      [user.id]
    );

    const dmIds = rows.filter((row) => !row.is_group).map((row) => row.id);
    const others = dmIds.length
      ? await query<{
          conversation_id: string;
          id: string;
          username: string;
          avatar_url: string | null;
          presence: string;
          frame_css_class: string | null;
          frame_image_url: string | null;
        }>(
          `SELECT cm.conversation_id, u.id, u.username, p.avatar_url,
                  ${presenceExpr("u", "us")} AS presence,
                  f.css_class AS frame_css_class, f.image_url AS frame_image_url
             FROM conversation_members cm
             JOIN users u ON u.id = cm.user_id
             JOIN profiles p ON p.user_id = u.id
             JOIN user_settings us ON us.user_id = u.id
             LEFT JOIN frames f ON f.id = p.equipped_frame_id
            WHERE cm.conversation_id = ANY($1::uuid[]) AND cm.user_id <> $2 AND cm.left_at IS NULL`,
          [dmIds, user.id]
        )
      : [];
    const otherMap = new Map(others.map((row) => [row.conversation_id, row]));

    const conversations = rows.map((row) => {
      const other = otherMap.get(row.id);
      return {
        ...row,
        unread_count: Number(row.unread_count ?? 0),
        other_username: other?.username ?? null,
        other_avatar: other?.avatar_url ?? null,
        other_id: other?.id ?? null,
        other_presence: other?.presence ?? null,
        other_frame_css_class: other?.frame_css_class ?? null,
        other_frame_image_url: other?.frame_image_url ?? null,
      };
    });

    return NextResponse.json({ conversations });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.mode === "dm") {
      await assertCanDm(user, data.userId);
      const dmKey = [user.id, data.userId].sort().join(":");

      const conversation = await transaction(async (client) => {
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [dmKey]);
        const existing = await client.query<{ id: string }>(
          "SELECT id FROM conversations WHERE dm_key = $1 LIMIT 1",
          [dmKey]
        );
        let id: string;
        if (existing.rows[0]) {
          id = existing.rows[0].id;
          await client.query("UPDATE conversations SET deleted_at = NULL, updated_at = now() WHERE id = $1", [id]);
          await client.query(
            `INSERT INTO conversation_members (conversation_id, user_id, role, hidden_at, left_at)
             VALUES ($1,$2,'member',NULL,NULL)
             ON CONFLICT (conversation_id, user_id)
             DO UPDATE SET hidden_at = NULL, left_at = NULL`,
            [id, user.id]
          );
          await client.query(
            `INSERT INTO conversation_members (conversation_id, user_id, role, hidden_at, left_at)
             VALUES ($1,$2,'member',NULL,NULL)
             ON CONFLICT (conversation_id, user_id)
             DO UPDATE SET hidden_at = NULL, left_at = NULL`,
            [id, data.userId]
          );
        } else {
          const created = await client.query<{ id: string }>(
            `INSERT INTO conversations (is_group, dm_key, created_by)
             VALUES (false, $1, $2) RETURNING id`,
            [dmKey, user.id]
          );
          id = created.rows[0].id;
          await client.query(
            "INSERT INTO conversation_members (conversation_id,user_id,role) VALUES ($1,$2,'owner')",
            [id, user.id]
          );
          await client.query(
            "INSERT INTO conversation_members (conversation_id,user_id,role) VALUES ($1,$2,'member')",
            [id, data.userId]
          );
        }
        return id;
      });

      await emitConversationEvent(conversation, "conversation:created", {
        conversationId: conversation,
        by: user.id,
      });
      return NextResponse.json({ ok: true, conversationId: conversation });
    }

    const uniqueIds = Array.from(new Set(data.userIds.filter((id) => id !== user.id)));
    if (!uniqueIds.length) throw new ApiError(422, "Escolha pelo menos um participante além de você.");
    if (uniqueIds.length > 4) throw new ApiError(422, "Um grupo pode ter no máximo 5 pessoas, incluindo você.");

    const targets = await query<{ id: string; status: string }>(
      "SELECT id, status FROM users WHERE id = ANY($1::uuid[])",
      [uniqueIds]
    );
    if (targets.length !== uniqueIds.length || targets.some((target) => target.status !== "active")) {
      throw new ApiError(404, "Um dos participantes não foi encontrado.");
    }
    for (const target of uniqueIds) {
      if (await areBlocked(user.id, target)) {
        throw new ApiError(403, "Não é possível adicionar um participante que bloqueou você ou que você bloqueou.");
      }
    }

    const conversationId = await transaction(async (client) => {
      const created = await client.query<{ id: string }>(
        `INSERT INTO conversations (name, image_url, is_group, created_by)
         VALUES ($1,$2,true,$3) RETURNING id`,
        [cleanText(data.name, 80), data.imageUrl || null, user.id]
      );
      const id = created.rows[0].id;
      await client.query(
        "INSERT INTO conversation_members (conversation_id,user_id,role) VALUES ($1,$2,'owner')",
        [id, user.id]
      );
      for (const memberId of uniqueIds) {
        await client.query(
          "INSERT INTO conversation_members (conversation_id,user_id,role) VALUES ($1,$2,'member')",
          [id, memberId]
        );
      }
      await client.query(
        `INSERT INTO private_messages (conversation_id, sender_id, content)
         VALUES ($1,$2,$3)`,
        [id, user.id, `${user.username} criou o grupo.`]
      );
      return id;
    });

    await Promise.all(
      uniqueIds.map((memberId) =>
        createNotification({
          userId: memberId,
          actorId: user.id,
          type: "dm_message",
          title: "Você foi adicionado a um grupo",
          body: `#${user.username} criou o grupo “${cleanText(data.name, 80)}”.`,
          entityType: "conversation",
          entityId: conversationId,
          data: { conversationId },
          force: true,
        })
      )
    );
    await emitConversationEvent(conversationId, "conversation:created", { conversationId, by: user.id });
    await screenContent({
      targetType: "conversation",
      targetId: conversationId,
      name: data.name,
    }).catch((error) => console.error("Falha na triagem automática de grupo.", error));

    return NextResponse.json({ ok: true, conversationId }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
