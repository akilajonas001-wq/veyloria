import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query, transaction } from "@/lib/db";
import { areBlocked, presenceExpr } from "@/lib/permissions";
import { emitConversationEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { screenContent } from "@/lib/moderation";

type Params = { params: Promise<{ id: string }> };

async function getConversation(conversationId: string) {
  const conversation = await one<{
    id: string;
    name: string | null;
    image_url: string | null;
    is_group: boolean;
    created_by: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }>(
    `SELECT id, name, image_url, is_group, created_by, created_at, updated_at, deleted_at
       FROM conversations WHERE id = $1 LIMIT 1`,
    [conversationId]
  );
  if (!conversation || conversation.deleted_at) throw new ApiError(404, "Conversa não encontrada.");
  return conversation;
}

async function getMembership(conversationId: string, userId: string) {
  const membership = await one<{
    role: "owner" | "admin" | "member";
    muted_until: string | null;
    hidden_at: string | null;
    left_at: string | null;
    last_read_at: string;
  }>(
    "SELECT role, muted_until, hidden_at, left_at, last_read_at FROM conversation_members WHERE conversation_id = $1 AND user_id = $2",
    [conversationId, userId]
  );
  if (!membership || membership.left_at) throw new ApiError(403, "Você não participa desta conversa.");
  return membership;
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    name: z.string().trim().min(2).max(80).optional(),
    imageUrl: z.string().max(500).nullable().optional(),
  }),
  z.object({ action: z.literal("addMembers"), userIds: z.array(z.string().uuid()).min(1).max(20) }),
  z.object({ action: z.literal("removeMember"), userId: z.string().uuid() }),
  z.object({ action: z.literal("leave") }),
  z.object({ action: z.literal("hide") }),
  z.object({ action: z.literal("mute"), hours: z.coerce.number().int().min(1).max(720).optional().default(8) }),
  z.object({ action: z.literal("unmute") }),
  z.object({ action: z.literal("promote"), userId: z.string().uuid() }),
  z.object({ action: z.literal("demote"), userId: z.string().uuid() }),
  z.object({ action: z.literal("transfer"), userId: z.string().uuid() }),
]);

export async function GET(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const conversation = await getConversation(id);
    const membership = await getMembership(id, user.id);

    const members = await query<{
      id: string;
      username: string;
      role: "owner" | "admin" | "member";
      avatar_url: string | null;
      avatar_framing: { x: number; y: number; zoom: number };
      frame_css_class: string | null;
      frame_image_url: string | null;
      presence: string;
      joined_at: string;
    }>(
      `SELECT u.id, u.username, cm.role, p.avatar_url, p.avatar_framing,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              ${presenceExpr("u", "us")} AS presence, cm.joined_at
         FROM conversation_members cm
         JOIN users u ON u.id = cm.user_id
         JOIN profiles p ON p.user_id = u.id
         JOIN user_settings us ON us.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE cm.conversation_id = $1 AND cm.left_at IS NULL
        ORDER BY CASE cm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username ASC`,
      [id]
    );

    const other = !conversation.is_group ? members.find((member) => member.id !== user.id) ?? null : null;

    return NextResponse.json({
      conversation,
      membership,
      members,
      other,
      isOwner: membership.role === "owner",
      canManage: membership.role === "owner" || membership.role === "admin",
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const conversation = await getConversation(id);
    const membership = await getMembership(id, user.id);
    const data = await parseBody(request, schema);

    if (data.action === "hide") {
      await query("UPDATE conversation_members SET hidden_at = now() WHERE conversation_id = $1 AND user_id = $2", [id, user.id]);
      return NextResponse.json({ ok: true, hidden: true });
    }

    if (data.action === "leave") {
      if (conversation.is_group && membership.role === "owner") {
        const others = await one<{ count: string }>(
          "SELECT count(*)::text AS count FROM conversation_members WHERE conversation_id = $1 AND user_id <> $2 AND left_at IS NULL",
          [id, user.id]
        );
        if (Number(others?.count ?? 0) > 0) {
          throw new ApiError(409, "Transfira a liderança do grupo antes de sair.");
        }
      }
      await query("UPDATE conversation_members SET left_at = now(), hidden_at = now() WHERE conversation_id = $1 AND user_id = $2", [id, user.id]);
      await emitConversationEvent(id, "conversation:member_left", { conversationId: id, userId: user.id });
      return NextResponse.json({ ok: true, left: true });
    }

    if (data.action === "mute") {
      await query(
        "UPDATE conversation_members SET muted_until = now() + ($1 || ' hours')::interval WHERE conversation_id = $2 AND user_id = $3",
        [String(data.hours), id, user.id]
      );
      return NextResponse.json({ ok: true });
    }

    if (data.action === "unmute") {
      await query("UPDATE conversation_members SET muted_until = NULL WHERE conversation_id = $1 AND user_id = $2", [id, user.id]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "update") {
      if (!conversation.is_group) throw new ApiError(400, "Conversas privadas não podem ser renomeadas.");
      if (membership.role !== "owner" && membership.role !== "admin") {
        throw new ApiError(403, "Apenas administradores do grupo podem alterar suas informações.");
      }
      const fields: string[] = [];
      const values: unknown[] = [];
      let index = 1;
      if (data.name !== undefined) {
        fields.push(`name = $${index}`);
        values.push(cleanText(data.name, 80));
        index += 1;
      }
      if (data.imageUrl !== undefined) {
        if (data.imageUrl && !data.imageUrl.startsWith("/uploads/")) throw new ApiError(422, "Imagem inválida.");
        fields.push(`image_url = $${index}`);
        values.push(data.imageUrl || null);
        index += 1;
      }
      if (!fields.length) return NextResponse.json({ ok: true });
      values.push(id);
      await query(`UPDATE conversations SET ${fields.join(", ")}, updated_at = now() WHERE id = $${index}`, values);
      await emitConversationEvent(id, "conversation:updated", { conversationId: id, by: user.id });
      if (data.name !== undefined) {
        await screenContent({
          targetType: "conversation",
          targetId: id,
          name: data.name,
        }).catch((error) => console.error("Falha na triagem automática de grupo.", error));
      }
      return NextResponse.json({ ok: true });
    }

    if (data.action === "addMembers") {
      if (!conversation.is_group) throw new ApiError(400, "Adicione participantes apenas a grupos.");
      if (membership.role !== "owner" && membership.role !== "admin") {
        throw new ApiError(403, "Apenas administradores do grupo podem adicionar participantes.");
      }
      const uniqueIds = Array.from(new Set(data.userIds.filter((memberId) => memberId !== user.id)));
      const targets = await query<{ id: string; username: string; status: string }>(
        "SELECT id, username, status FROM users WHERE id = ANY($1::uuid[])",
        [uniqueIds]
      );
      if (targets.length !== uniqueIds.length || targets.some((target) => target.status !== "active")) {
        throw new ApiError(404, "Um dos usuários não foi encontrado.");
      }
      for (const target of uniqueIds) {
        if (await areBlocked(user.id, target)) throw new ApiError(403, "Não é possível adicionar este usuário.");
      }
      const addedIds = await transaction(async (client) => {
        await client.query("SELECT id FROM conversations WHERE id = $1 FOR UPDATE", [id]);
        const active = await client.query<{ user_id: string }>(
          "SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND left_at IS NULL",
          [id]
        );
        const activeIds = new Set(active.rows.map((row) => row.user_id));
        const newIds = uniqueIds.filter((memberId) => !activeIds.has(memberId));
        if (activeIds.size + newIds.length > 5) {
          throw new ApiError(409, "O grupo pode ter no máximo 5 pessoas, incluindo você.");
        }
        if (!newIds.length) return [];
        for (const memberId of newIds) {
          await client.query(
            `INSERT INTO conversation_members (conversation_id,user_id,role,left_at,hidden_at)
             VALUES ($1,$2,'member',NULL,NULL)
             ON CONFLICT (conversation_id,user_id) DO UPDATE SET left_at = NULL, hidden_at = NULL`,
            [id, memberId]
          );
        }
        await client.query(
          `INSERT INTO private_messages (conversation_id, sender_id, content)
           VALUES ($1,$2,$3)`,
          [id, user.id, `${targets.filter((target) => newIds.includes(target.id)).map((target) => `#${target.username}`).join(", ")} entrou(aram) no grupo.`]
        );
        await client.query("UPDATE conversations SET updated_at = now() WHERE id = $1", [id]);
        return newIds;
      });
      await Promise.all(
        addedIds.map((memberId) =>
          createNotification({
            userId: memberId,
            actorId: user.id,
            type: "dm_message",
            title: "Você foi adicionado a um grupo",
            body: `#${user.username} adicionou você ao grupo “${conversation.name || "sem nome"}”.`,
            entityType: "conversation",
            entityId: id,
            data: { conversationId: id },
            force: true,
          })
        )
      );
      await emitConversationEvent(id, "conversation:members_changed", { conversationId: id, by: user.id });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "removeMember") {
      if (!conversation.is_group) throw new ApiError(400, "Esta ação é exclusiva de grupos.");
      if (membership.role !== "owner" && membership.role !== "admin") {
        throw new ApiError(403, "Apenas administradores do grupo podem remover participantes.");
      }
      if (data.userId === user.id) {
        return NextResponse.json({ error: "Use a opção sair do grupo." }, { status: 400 });
      }
      const target = await one<{ role: string; username: string; left_at: string | null }>(
        `SELECT cm.role, u.username, cm.left_at FROM conversation_members cm
          JOIN users u ON u.id = cm.user_id
         WHERE cm.conversation_id = $1 AND cm.user_id = $2`,
        [id, data.userId]
      );
      if (!target || target.left_at) throw new ApiError(404, "Participante não encontrado.");
      if (target.role === "owner") throw new ApiError(403, "O líder do grupo não pode ser removido.");
      if (membership.role === "admin" && target.role === "admin") {
        throw new ApiError(403, "Administradores não podem remover outros administradores.");
      }
      await query("UPDATE conversation_members SET left_at = now(), hidden_at = now() WHERE conversation_id = $1 AND user_id = $2", [id, data.userId]);
      await query(
        "INSERT INTO private_messages (conversation_id, sender_id, content) VALUES ($1,$2,$3)",
        [id, user.id, `#${target.username} foi removido(a) do grupo.`]
      );
      await createNotification({
        userId: data.userId,
        actorId: user.id,
        type: "moderation",
        title: "Você foi removido de um grupo",
        body: `Você não participa mais do grupo “${conversation.name || "sem nome"}”.`,
        entityType: "conversation",
        entityId: id,
        force: true,
      });
      await emitConversationEvent(id, "conversation:members_changed", { conversationId: id, by: user.id });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "promote" || data.action === "demote" || data.action === "transfer") {
      if (!conversation.is_group) throw new ApiError(400, "Esta ação é exclusiva de grupos.");
      if (membership.role !== "owner") throw new ApiError(403, "Apenas o líder do grupo pode gerenciar administradores.");
      const target = await one<{ role: string; username: string; left_at: string | null }>(
        `SELECT cm.role, u.username, cm.left_at FROM conversation_members cm
          JOIN users u ON u.id = cm.user_id
         WHERE cm.conversation_id = $1 AND cm.user_id = $2`,
        [id, data.userId]
      );
      if (!target || target.left_at) throw new ApiError(404, "Participante não encontrado.");
      await transaction(async (client) => {
        if (data.action === "transfer") {
          await client.query("UPDATE conversation_members SET role = 'owner' WHERE conversation_id = $1 AND user_id = $2", [id, data.userId]);
          await client.query("UPDATE conversation_members SET role = 'admin' WHERE conversation_id = $1 AND user_id = $2", [id, user.id]);
          await client.query("UPDATE conversations SET created_by = $1 WHERE id = $2", [data.userId, id]);
        } else {
          await client.query(
            "UPDATE conversation_members SET role = $1 WHERE conversation_id = $2 AND user_id = $3",
            [data.action === "promote" ? "admin" : "member", id, data.userId]
          );
        }
        await client.query(
          "INSERT INTO private_messages (conversation_id, sender_id, content) VALUES ($1,$2,$3)",
          [
            id,
            user.id,
            data.action === "transfer"
              ? `#${target.username} agora lidera o grupo.`
              : data.action === "promote"
                ? `#${target.username} agora é administrador(a) do grupo.`
                : `#${target.username} não é mais administrador(a) do grupo.`,
          ]
        );
      });
      await createNotification({
        userId: data.userId,
        actorId: user.id,
        type: "dm_message",
        title: data.action === "transfer" ? "Você agora lidera um grupo" : "Permissões do grupo atualizadas",
        body: `Suas permissões em “${conversation.name || "sem nome"}” foram atualizadas.`,
        entityType: "conversation",
        entityId: id,
        force: true,
      });
      await emitConversationEvent(id, "conversation:members_changed", { conversationId: id, by: user.id });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const conversation = await getConversation(id);
    const membership = await getMembership(id, user.id);
    if (!conversation.is_group) throw new ApiError(400, "Conversas privadas não podem ser excluídas.");
    if (membership.role !== "owner") throw new ApiError(403, "Apenas o líder do grupo pode excluir o grupo.");

    const members = await query<{ user_id: string }>(
      "SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND left_at IS NULL",
      [id]
    );
    await query("UPDATE conversations SET deleted_at = now() WHERE id = $1", [id]);
    await Promise.all(
      members.filter((member) => member.user_id !== user.id).map((member) =>
        createNotification({
          userId: member.user_id,
          actorId: user.id,
          type: "moderation",
          title: "Grupo encerrado",
          body: `O grupo “${conversation.name || "sem nome"}” foi excluído.`,
          entityType: "conversation",
          entityId: id,
          force: true,
        })
      )
    );
    await emitConversationEvent(id, "conversation:deleted", { conversationId: id, by: user.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
