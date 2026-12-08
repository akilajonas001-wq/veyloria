import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

type Params = { params: Promise<{ id: string }> };

const schema = z.object({
  action: z.enum(["review", "resolve", "reject"]),
  note: z.string().max(1000).optional(),
  deleteContent: z.boolean().optional().default(false),
  suspendHours: z.coerce.number().int().min(1).max(720).optional(),
  ban: z.boolean().optional().default(false),
  banAllMembers: z.boolean().optional().default(false),
  banUserId: z.string().uuid().optional(),
});

function isAdminRole(role: string) {
  return role === "platform_owner" || role === "admin";
}

type MemberRow = { id: string; username: string; global_role: string };

async function reportMemberRows(targetType: string, targetId: string): Promise<MemberRow[]> {
  if (targetType === "room") {
    return query<MemberRow>(
      `SELECT u.id, u.username, u.global_role
         FROM room_members rm JOIN users u ON u.id = rm.user_id
        WHERE rm.room_id = $1`,
      [targetId]
    );
  }
  if (targetType === "conversation") {
    return query<MemberRow>(
      `SELECT u.id, u.username, u.global_role
         FROM conversation_members cm JOIN users u ON u.id = cm.user_id
        WHERE cm.conversation_id = $1 AND cm.left_at IS NULL`,
      [targetId]
    );
  }
  return [];
}

async function banUsers(actorId: string, ids: string[], reason: string, reportId: string) {
  if (!ids.length) return 0;
  const banned = await query<{ id: string }>(
    `UPDATE users SET status = 'banned', status_reason = $1, suspended_until = NULL
      WHERE id = ANY($2::uuid[]) AND global_role = 'user' AND status <> 'banned'
      RETURNING id`,
    [cleanText(reason, 500), ids]
  );
  const bannedIds = banned.map((row) => row.id);
  if (!bannedIds.length) return 0;
  await query("UPDATE sessions SET revoked_at = now() WHERE user_id = ANY($1::uuid[]) AND revoked_at IS NULL", [bannedIds]);
  await Promise.all(
    bannedIds.map((userId) =>
      createNotification({
        userId,
        actorId,
        type: "moderation",
        title: "Conta banida",
        body: cleanText(reason, 500),
        entityType: "report",
        entityId: reportId,
        force: true,
      })
    )
  );
  return bannedIds.length;
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const actor = await requireApiUser();
    if (!isStaff(actor.global_role)) throw new ApiError(403, "Acesso restrito à equipe.");
    const { id } = await params;
    const data = await parseBody(request, schema);

    if ((data.ban || data.suspendHours || data.banAllMembers || data.banUserId) && actor.global_role !== "platform_owner") {
      throw new ApiError(403, "Apenas o dono da plataforma pode banir ou suspender contas.");
    }

    const report = await one<{
      id: string;
      reporter_id: string | null;
      target_type: string;
      target_id: string | null;
      reported_user_id: string | null;
      reason: string;
      status: string;
    }>(
      `SELECT id, reporter_id, target_type, target_id, reported_user_id, reason, status
         FROM reports WHERE id = $1`,
      [id]
    );
    if (!report) throw new ApiError(404, "Denúncia não encontrada.");
    if (report.status === "resolved" || report.status === "rejected") {
      throw new ApiError(409, "Esta denúncia já foi encerrada.");
    }

    const status = data.action === "review" ? "in_review" : data.action === "resolve" ? "resolved" : "rejected";

    if (data.deleteContent && report.target_type === "room" && !data.note?.trim()) {
      throw new ApiError(422, "Informe o motivo da exclusão. Ele será enviado ao proprietário da sala.");
    }

    if (data.deleteContent && report.target_id) {
      if (report.target_type === "room_message") {
        await query("UPDATE room_messages SET deleted_at = now(), content = '', image_url = NULL WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      } else if (report.target_type === "comment") {
        await query("UPDATE comments SET deleted_at = now(), content = '' WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      } else if (report.target_type === "private_message") {
        await query("UPDATE private_messages SET deleted_at = now(), content = '', image_url = NULL WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      } else if (report.target_type === "room") {
        if (!isAdminRole(actor.global_role)) throw new ApiError(403, "Apenas a administração pode excluir salas.");
        const room = await one<{ name: string; owner_id: string }>(
          "SELECT name, owner_id FROM rooms WHERE id = $1 AND deleted_at IS NULL",
          [report.target_id]
        );
        await query("UPDATE rooms SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
        if (room) {
          await createNotification({
            userId: room.owner_id,
            actorId: actor.id,
            type: "room_deleted",
            title: "Sala excluída pela administração",
            body: `A sala “${room.name}” foi excluída pela equipe da Veyloria. Motivo: ${cleanText(data.note || "", 500)}`,
            entityType: "room",
            entityId: report.target_id,
            data: { roomId: report.target_id, roomName: room.name, reason: data.note ?? null },
            force: true,
          });
        }
      } else if (report.target_type === "conversation") {
        if (!isAdminRole(actor.global_role)) throw new ApiError(403, "Apenas a administração pode excluir grupos.");
        await query("UPDATE conversations SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      } else if (report.target_type === "subroom") {
        if (!isAdminRole(actor.global_role)) throw new ApiError(403, "Apenas a administração pode excluir sub-salas.");
        await query("UPDATE room_subrooms SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      }
    }

    let punished = false;
    if (report.reported_user_id && (data.ban || data.suspendHours)) {
      if (data.ban) {
        const banned = await query<{ id: string }>(
          `UPDATE users SET status = 'banned', status_reason = $1, suspended_until = NULL
            WHERE id = $2 AND global_role <> 'platform_owner' AND status <> 'banned'
            RETURNING id`,
          [cleanText(data.note || "Violação das diretrizes da comunidade.", 500), report.reported_user_id]
        );
        if (banned.length) {
          await query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [report.reported_user_id]);
          punished = true;
          await createNotification({
            userId: report.reported_user_id,
            actorId: actor.id,
            type: "moderation",
            title: "Conta banida",
            body: cleanText(data.note || "Sua conta foi banida da plataforma.", 500),
            entityType: "report",
            entityId: report.id,
            force: true,
          });
        }
      } else if (data.suspendHours) {
        const suspended = await query<{ id: string }>(
          `UPDATE users SET status = 'suspended', suspended_until = now() + ($1 || ' hours')::interval,
                  status_reason = $2 WHERE id = $3 AND global_role <> 'platform_owner'
           RETURNING id`,
          [String(data.suspendHours), cleanText(data.note || "Suspensão temporária.", 500), report.reported_user_id]
        );
        if (suspended.length) {
          await query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [report.reported_user_id]);
          punished = true;
          await createNotification({
            userId: report.reported_user_id,
            actorId: actor.id,
            type: "moderation",
            title: "Conta suspensa",
            body: cleanText(data.note || "Sua conta foi suspensa temporariamente.", 500),
            entityType: "report",
            entityId: report.id,
            force: true,
          });
        }
      }
    }

    let bannedExtraCount = 0;
    if (data.banAllMembers || data.banUserId) {
      if (!["room", "conversation"].includes(report.target_type)) {
        throw new ApiError(422, "Esta ação só se aplica a salas ou grupos.");
      }
      const members = await reportMemberRows(report.target_type, report.target_id ?? "");
      const ids = new Set<string>();
      if (data.banAllMembers) {
        for (const member of members) {
          if (member.global_role === "user" && member.id !== actor.id) ids.add(member.id);
        }
      }
      if (data.banUserId) {
        const target = members.find((member) => member.id === data.banUserId);
        if (!target) throw new ApiError(404, "O membro escolhido não participa mais deste alvo.");
        if (target.global_role !== "user") {
          throw new ApiError(403, "Contas da equipe não podem ser banidas por esta ação.");
        }
        ids.add(target.id);
      }
      if (data.ban && report.reported_user_id) ids.delete(report.reported_user_id);
      bannedExtraCount = await banUsers(
        actor.id,
        [...ids],
        data.note || "Violação das diretrizes da comunidade.",
        report.id
      );
      if (bannedExtraCount > 0) punished = true;
    }

    await query(
      `UPDATE reports SET status = $1, resolution_note = $2, handled_by = $3, updated_at = now()
        WHERE id = $4`,
      [status, data.note ? cleanText(data.note, 1000) : null, actor.id, report.id]
    );

    await query(
      `INSERT INTO admin_logs (actor_id, action, target_type, target_id, details)
       VALUES ($1, $2, 'report', $3, $4)`,
      [
        actor.id,
        `report:${data.action}`,
        report.id,
        JSON.stringify({
          targetType: report.target_type,
          targetId: report.target_id,
          reportedUserId: report.reported_user_id,
          ban: data.ban,
          banAllMembers: data.banAllMembers,
          banUserId: data.banUserId ?? null,
          bannedExtraCount,
          suspendHours: data.suspendHours ?? null,
          deleteContent: data.deleteContent,
          note: data.note ?? null,
        }),
      ]
    );

    if (data.action !== "review" && report.reporter_id) {
      await createNotification({
        userId: report.reporter_id,
        actorId: actor.id,
        type: "report_update",
        title: data.action === "resolve" ? "Sua denúncia foi resolvida" : "Sua denúncia foi analisada",
        body:
          data.action === "resolve"
            ? punished || data.deleteContent
              ? "A equipe tomou as providências necessárias. Obrigado por ajudar a manter Veyloria seguro."
              : "A denúncia foi encerrada após análise da equipe."
            : "Após análise, a denúncia foi encerrada sem novas medidas.",
        entityType: "report",
        entityId: report.id,
        force: true,
      });
    }

    return NextResponse.json({ ok: true, status });
  } catch (error) {
    return jsonError(error);
  }
}
