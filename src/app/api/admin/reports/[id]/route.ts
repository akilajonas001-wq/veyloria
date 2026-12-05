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
});

function isAdminRole(role: string) {
  return role === "platform_owner" || role === "admin";
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const actor = await requireApiUser();
    if (!isStaff(actor.global_role)) throw new ApiError(403, "Acesso restrito à equipe.");
    const { id } = await params;
    const data = await parseBody(request, schema);

    if ((data.ban || data.suspendHours) && actor.global_role !== "platform_owner") {
      throw new ApiError(403, "Apenas o dono da plataforma pode banir ou suspender contas.");
    }

    const report = await one<{
      id: string;
      reporter_id: string;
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

    if (data.deleteContent && report.target_id) {
      if (report.target_type === "room_message") {
        await query("UPDATE room_messages SET deleted_at = now(), content = '', image_url = NULL WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      } else if (report.target_type === "comment") {
        await query("UPDATE comments SET deleted_at = now(), content = '' WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      } else if (report.target_type === "private_message") {
        await query("UPDATE private_messages SET deleted_at = now(), content = '', image_url = NULL WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      } else if (report.target_type === "room") {
        if (!isAdminRole(actor.global_role)) throw new ApiError(403, "Apenas a administração pode excluir salas.");
        await query("UPDATE rooms SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [report.target_id]);
      }
    }

    let punished = false;
    if (report.reported_user_id && (data.ban || data.suspendHours)) {
      if (data.ban) {
        await query(
          "UPDATE users SET status = 'banned', status_reason = $1, suspended_until = NULL WHERE id = $2 AND global_role <> 'platform_owner'",
          [cleanText(data.note || "Violação das diretrizes da comunidade.", 500), report.reported_user_id]
        );
      } else if (data.suspendHours) {
        await query(
          `UPDATE users SET status = 'suspended', suspended_until = now() + ($1 || ' hours')::interval,
                  status_reason = $2 WHERE id = $3 AND global_role <> 'platform_owner'`,
          [String(data.suspendHours), cleanText(data.note || "Suspensão temporária.", 500), report.reported_user_id]
        );
      }
      await query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [report.reported_user_id]);
      punished = true;
      await createNotification({
        userId: report.reported_user_id,
        actorId: actor.id,
        type: "moderation",
        title: data.ban ? "Conta banida" : "Conta suspensa",
        body: cleanText(data.note || (data.ban ? "Sua conta foi banida da plataforma." : "Sua conta foi suspensa temporariamente."), 500),
        entityType: "report",
        entityId: report.id,
        force: true,
      });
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
          suspendHours: data.suspendHours ?? null,
          deleteContent: data.deleteContent,
          note: data.note ?? null,
        }),
      ]
    );

    if (data.action !== "review") {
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
