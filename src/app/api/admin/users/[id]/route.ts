import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query, transaction } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

type Params = { params: Promise<{ id: string }> };

function isAdminRole(role: string) {
  return role === "platform_owner" || role === "admin";
}

function roleLabel(role: string) {
  return role === "platform_owner"
    ? "dono da plataforma"
    : role === "admin"
      ? "administração"
      : role === "moderator"
        ? "moderação"
        : "viajante";
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setRole"), role: z.enum(["platform_owner", "admin", "moderator", "user"]) }),
  z.object({ action: z.literal("warn"), reason: z.string().trim().min(3, "Descreva o motivo da advertência.").max(500) }),
  z.object({ action: z.literal("suspend"), hours: z.coerce.number().int().min(1).max(8760), reason: z.string().max(500).optional() }),
  z.object({
    action: z.literal("ban"),
    reason: z.string().max(500).optional(),
    durationHours: z.coerce.number().int().min(0).max(87600).optional(),
  }),
  z.object({ action: z.literal("unban") }),
  z.object({ action: z.literal("logoutSessions") }),
]);

export async function PATCH(request: Request, { params }: Params) {
  try {
    const actor = await requireApiUser();
    if (!isAdminRole(actor.global_role)) throw new ApiError(403, "Apenas a administração pode gerenciar usuários.");
    const { id } = await params;
    if (id === actor.id) throw new ApiError(400, "Você não pode aplicar esta ação a si mesmo.");
    const data = await parseBody(request, schema);

    const target = await one<{ id: string; username: string; global_role: string; status: string }>(
      "SELECT id, username, global_role, status FROM users WHERE id = $1",
      [id]
    );
    if (!target) throw new ApiError(404, "Usuário não encontrado.");

    if (actor.global_role === "admin" && (target.global_role === "admin" || target.global_role === "platform_owner")) {
      throw new ApiError(403, "Administradores não podem modificar outros administradores ou o dono da plataforma.");
    }
    if (data.action !== "setRole" && target.global_role === "platform_owner") {
      if (data.action === "unban" || data.action === "logoutSessions") {
        // Reativação e encerramento de sessões continuam permitidos ao dono.
      } else {
        throw new ApiError(403, "O dono da plataforma não pode ser advertido, suspenso ou banido.");
      }
    }

    if (data.action === "setRole") {
      if (actor.global_role !== "platform_owner") throw new ApiError(403, "Apenas o dono da plataforma pode alterar cargos.");
      await query("UPDATE users SET global_role = $1, updated_at = now() WHERE id = $2", [data.role, id]);
      if (data.role === "platform_owner") {
        await query(
          `INSERT INTO user_frames (user_id, frame_id, granted_by)
           SELECT $1, f.id, $1 FROM frames f WHERE f.access IN ('staff', 'founder')
           ON CONFLICT DO NOTHING`,
          [id]
        );
      }
      await createNotification({
        userId: id,
        actorId: actor.id,
        type: "system",
        title: "Seu cargo foi atualizado",
        body: `Você agora é ${roleLabel(data.role)} em Veyloria.`,
        entityType: "user",
        entityId: id,
        force: true,
      });
    } else if (data.action === "warn") {
      if (target.status === "banned") throw new ApiError(409, "Esta conta já está banida.");
      if (actor.global_role === "admin" && target.global_role === "admin") {
        throw new ApiError(403, "Administradores não podem advertir outros administradores.");
      }
      const reason = cleanText(data.reason, 500);
      const ownerWarning = actor.global_role === "platform_owner";

      const result = await transaction(async (client) => {
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`global-warn:${id}`]);
        const active = await client.query<{ count: number }>(
          `SELECT count(*)::int AS count FROM global_warnings
            WHERE target_id = $1 AND revoked_at IS NULL
              AND (expires_at IS NULL OR expires_at > now())`,
          [id]
        );
        const sequence = Math.min((active.rows[0]?.count ?? 0) + 1, 3);
        let expiresAt: Date | null = null;
        if (!ownerWarning && sequence === 1) expiresAt = new Date(Date.now() + 24 * 60 * 60_000);
        if (!ownerWarning && sequence === 2) expiresAt = new Date(Date.now() + 3 * 24 * 60 * 60_000);

        await client.query(
          `INSERT INTO global_warnings (target_id, admin_id, actor_role, sequence, reason, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, actor.id, actor.global_role, sequence, reason, expiresAt]
        );

        if (sequence >= 3) {
          await client.query(
            "UPDATE users SET status = 'banned', suspended_until = NULL, status_reason = $1, updated_at = now() WHERE id = $2",
            [reason, id]
          );
          await client.query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [id]);
        }
        return { sequence, expiresAt };
      });

      if (result.sequence >= 3) {
        await createNotification({
          userId: id,
          actorId: actor.id,
          type: "moderation",
          title: "Advertência 3 de 3 — conta banida",
          body: `Você recebeu a terceira advertência (3 de 3) e sua conta foi banida permanentemente de Veyloria. Motivo: ${reason}`,
          entityType: "user",
          entityId: id,
          force: true,
        });
      } else {
        const validity = result.expiresAt
          ? " Esta advertência permanece válida até o prazo indicado; depois disso, deixa de contar para o limite."
          : " Esta advertência não tem prazo de expiração.";
        await createNotification({
          userId: id,
          actorId: actor.id,
          type: "moderation",
          title: `Advertência ${result.sequence} de 3`,
          body: `Você recebeu uma advertência (${result.sequence} de 3).${validity} Motivo: ${reason}`,
          entityType: "user",
          entityId: id,
          data: { warningSequence: result.sequence, expiresAt: result.expiresAt?.toISOString() ?? null },
          force: true,
        });
      }
    } else if (data.action === "ban") {
      if (actor.global_role !== "platform_owner") throw new ApiError(403, "Apenas o dono da plataforma pode banir usuários.");
      const hours = data.durationHours && data.durationHours > 0 ? data.durationHours : null;
      const reason = cleanText(
        data.reason || (hours ? "Banimento temporário aplicado pelo dono da plataforma." : "Banimento permanente aplicado pelo dono da plataforma."),
        500
      );
      await query(
        `UPDATE users
            SET status = 'banned', suspended_until = CASE WHEN $1::int IS NULL THEN NULL ELSE now() + ($1 || ' hours')::interval END,
                status_reason = $2, updated_at = now()
          WHERE id = $3`,
        [hours, reason, id]
      );
      await query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [id]);
      await createNotification({
        userId: id,
        actorId: actor.id,
        type: "moderation",
        title: hours ? "Conta banida temporariamente" : "Conta banida permanentemente",
        body: hours
          ? `Sua conta foi banida por ${hours} hora(s). Motivo: ${reason}`
          : `Sua conta foi banida permanentemente de Veyloria. Motivo: ${reason}`,
        entityType: "user",
        entityId: id,
        force: true,
      });
    } else if (data.action === "suspend") {
      if (actor.global_role !== "platform_owner") throw new ApiError(403, "Apenas o dono da plataforma pode suspender usuários.");
      const reason = cleanText(data.reason || "Suspensão administrativa.", 500);
      await query(
        `UPDATE users SET status = 'suspended', suspended_until = now() + ($1 || ' hours')::interval,
                status_reason = $2, updated_at = now() WHERE id = $3`,
        [String(data.hours), reason, id]
      );
      await query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [id]);
      await createNotification({
        userId: id,
        actorId: actor.id,
        type: "moderation",
        title: "Conta suspensa",
        body: `Sua conta está suspensa por ${data.hours} hora(s). Motivo: ${reason}`,
        entityType: "user",
        entityId: id,
        force: true,
      });
    } else if (data.action === "unban") {
      if (actor.global_role !== "platform_owner") throw new ApiError(403, "Apenas o dono da plataforma pode reativar contas banidas.");
      await query(
        "UPDATE users SET status = 'active', suspended_until = NULL, status_reason = NULL, updated_at = now() WHERE id = $1",
        [id]
      );
      await createNotification({
        userId: id,
        actorId: actor.id,
        type: "moderation",
        title: "Conta reativada",
        body: "Sua conta foi reativada. Bem-vindo de volta a Veyloria.",
        entityType: "user",
        entityId: id,
        force: true,
      });
    } else {
      await query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [id]);
    }

    await query(
      `INSERT INTO admin_logs (actor_id, action, target_type, target_id, details)
       VALUES ($1, $2, 'user', $3, $4)`,
      [actor.id, `user:${data.action}`, id, JSON.stringify({ ...data, username: target.username })]
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
