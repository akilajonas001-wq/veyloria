import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, isStaff, jsonError, parseBody, requireApiUser, ApiError } from "@/lib/api";
import { one, query, transaction } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { getMembership } from "@/lib/permissions";
import { logRoomOversight } from "@/lib/oversight";

type Params = { params: Promise<{ id: string }> };

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("warn"), targetId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }),
  z.object({ action: z.literal("mute"), targetId: z.string().uuid(), durationMinutes: z.coerce.number().int().min(5).max(43200), reason: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("unmute"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("ban"), targetId: z.string().uuid(), reason: z.string().trim().min(3).max(500), durationHours: z.coerce.number().int().min(1).max(8760).nullable().optional() }),
  z.object({ action: z.literal("unban"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("promote"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("demote"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("kick"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("transfer"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("revokeWarning"), warningId: z.string().uuid(), reason: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("respondJoin"), requestId: z.string().uuid(), accept: z.boolean() }),
]);

async function logAction(
  roomId: string,
  actorId: string,
  action: string,
  targetId: string | null,
  details: Record<string, unknown>,
  oversight = false
) {
  await query(
    "INSERT INTO moderation_logs (room_id,actor_id,action,target_id,details) VALUES ($1,$2,$3,$4,$5)",
    [roomId, actorId, action, targetId, JSON.stringify(details)]
  );
  if (oversight) {
    await logRoomOversight(actorId, roomId, `room:${action}`, { targetId, ...details });
  }
}

async function notify(roomId: string, targetId: string, actorId: string, title: string, body: string) {
  const room = await one<{ name: string }>("SELECT name FROM rooms WHERE id = $1", [roomId]);
  await createNotification({
    userId: targetId,
    actorId,
    type: "moderation",
    title,
    body,
    entityType: "room",
    entityId: roomId,
    data: { roomId, roomName: room?.name },
    force: true,
  });
}

export async function POST(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const data = await parseBody(request, schema);
    const membership = await getMembership(id, user.id);
    const staff = isStaff(user.global_role);
    if (!membership && !staff) return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
    // A equipe tem os mesmos poderes do proprietário, mesmo sem membership.
    const isOwner = membership?.role === "owner" || staff;
    const isAdmin = membership?.role === "admin" || isOwner;

    if (!isAdmin) return NextResponse.json({ error: "Apenas a administração da sala pode fazer isso." }, { status: 403 });

    const targetId = "targetId" in data ? data.targetId : null;
    const targetMembership = targetId
      ? await one<{ role: "owner" | "admin" | "member"; username: string }>(
          `SELECT rm.role, u.username FROM room_members rm JOIN users u ON u.id = rm.user_id
            WHERE rm.room_id = $1 AND rm.user_id = $2`,
          [id, targetId]
        )
      : null;

    if (targetId && !targetMembership && !["ban", "unban"].includes(data.action)) {
      return NextResponse.json({ error: "Este usuário não participa da sala." }, { status: 404 });
    }
    if (targetMembership?.role === "owner") {
      return NextResponse.json({ error: "O proprietário da sala não pode sofrer esta ação." }, { status: 403 });
    }
    if (!isOwner && targetMembership?.role === "admin") {
      return NextResponse.json({ error: "Administradores não podem agir contra outros administradores." }, { status: 403 });
    }
    if (targetId && targetId === user.id) {
      return NextResponse.json({ error: "Você não pode aplicar esta ação a si mesmo." }, { status: 400 });
    }

    const room = await one<{ name: string }>("SELECT name FROM rooms WHERE id = $1 AND deleted_at IS NULL", [id]);
    if (!room) return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });

    if (data.action === "warn") {
      const warningId = await transaction(async (client) => {
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`warn:${id}:${user.id}:${data.targetId}`]);
        if (!isOwner) {
          const recent = await client.query(
            `SELECT 1 FROM moderation_warnings
              WHERE room_id = $1 AND admin_id = $2 AND target_id = $3
                AND created_at > now() - interval '24 hours'
              LIMIT 1`,
            [id, user.id, data.targetId]
          );
          if (recent.rowCount) {
            throw new ApiError(429, "Você já advertiu este participante nas últimas 24 horas.");
          }
        }
        const result = await client.query<{ id: string }>(
          `INSERT INTO moderation_warnings (room_id,admin_id,target_id,reason)
           VALUES ($1,$2,$3,$4) RETURNING id`,
          [id, user.id, data.targetId, cleanText(data.reason, 500)]
        );
        await client.query(
          "INSERT INTO moderation_logs (room_id,actor_id,action,target_id,details) VALUES ($1,$2,'warn',$3,$4)",
          [id, user.id, data.targetId, JSON.stringify({ warningId: result.rows[0].id, reason: cleanText(data.reason, 500) })]
        );
        return result.rows[0].id;
      });
      if (staff) {
        await logRoomOversight(user.id, id, "room:warn", {
          targetId: data.targetId,
          warningId,
          reason: cleanText(data.reason, 500),
        });
      }
      await notify(id, data.targetId, user.id, "Advertência recebida", `Você recebeu uma advertência em “${room.name}”. Motivo: ${cleanText(data.reason, 500)}`);
      const count = await one<{ count: string }>(
        "SELECT count(*)::text AS count FROM moderation_warnings WHERE room_id = $1 AND target_id = $2 AND revoked_at IS NULL",
        [id, data.targetId]
      );
      await emitRoomEvent(id, "moderation", { roomId: id, action: "warn", targetId: data.targetId });
      return NextResponse.json({ ok: true, warningId, warningCount: Number(count?.count ?? 0) });
    }

    if (data.action === "mute") {
      const duration = data.durationMinutes;
      await query(
        "UPDATE room_mutes SET lifted_at = now(), lifted_by = $1 WHERE room_id = $2 AND user_id = $3 AND lifted_at IS NULL AND expires_at <= now()",
        [user.id, id, data.targetId]
      );
      const active = await one<{ id: string }>(
        "SELECT id FROM room_mutes WHERE room_id = $1 AND user_id = $2 AND lifted_at IS NULL",
        [id, data.targetId]
      );
      if (active) {
        await query(
          "UPDATE room_mutes SET expires_at = now() + ($1 || ' minutes')::interval, muted_by = $2, reason = $3, created_at = now() WHERE id = $4",
          [String(duration), user.id, cleanText(data.reason || "", 300) || null, active.id]
        );
      } else {
        await query(
          `INSERT INTO room_mutes (room_id,user_id,muted_by,reason,expires_at)
           VALUES ($1,$2,$3,$4, now() + ($5 || ' minutes')::interval)`,
          [id, data.targetId, user.id, cleanText(data.reason || "", 300) || null, String(duration)]
        );
      }
      await logAction(id, user.id, "mute", data.targetId, { durationMinutes: duration, reason: data.reason }, staff);
      await notify(id, data.targetId, user.id, "Silenciamento aplicado", `Você foi silenciado em “${room.name}” por ${duration} minutos.`);
      await emitRoomEvent(id, "moderation", { roomId: id, action: "mute", targetId: data.targetId });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "unmute") {
      const lifted = await query(
        "UPDATE room_mutes SET lifted_at = now(), lifted_by = $1 WHERE room_id = $2 AND user_id = $3 AND lifted_at IS NULL RETURNING id",
        [user.id, id, data.targetId]
      );
      if (!lifted[0]) return NextResponse.json({ error: "Este participante não está silenciado." }, { status: 409 });
      await logAction(id, user.id, "unmute", data.targetId, {}, staff);
      await notify(id, data.targetId, user.id, "Silenciamento removido", `Você pode voltar a falar em “${room.name}”.`);
      await emitRoomEvent(id, "moderation", { roomId: id, action: "unmute", targetId: data.targetId });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "ban") {
      let warningIds: string[] = [];
      if (!isOwner) {
        const warnings = await query<{ id: string }>(
          "SELECT id FROM moderation_warnings WHERE room_id = $1 AND target_id = $2 AND revoked_at IS NULL ORDER BY created_at ASC",
          [id, data.targetId]
        );
        if (warnings.length < 3) {
          return NextResponse.json(
            { error: `São necessárias 3 advertências válidas para banir. Este participante possui ${warnings.length}.` },
            { status: 403 }
          );
        }
        warningIds = warnings.map((w) => w.id);
      } else {
        const warnings = await query<{ id: string }>(
          "SELECT id FROM moderation_warnings WHERE room_id = $1 AND target_id = $2 AND revoked_at IS NULL",
          [id, data.targetId]
        );
        warningIds = warnings.map((w) => w.id);
      }
      await query(
        "UPDATE room_bans SET lifted_at = now(), lifted_by = $1 WHERE room_id = $2 AND user_id = $3 AND lifted_at IS NULL AND expires_at IS NOT NULL AND expires_at <= now()",
        [user.id, id, data.targetId]
      );
      const ban = await one<{ id: string }>(
        `INSERT INTO room_bans (room_id,user_id,banned_by,reason,expires_at,warning_ids)
         VALUES ($1,$2,$3,$4, $5::timestamptz, $6::uuid[])
         RETURNING id`,
        [
          id,
          data.targetId,
          user.id,
          cleanText(data.reason, 500),
          data.durationHours ? new Date(Date.now() + data.durationHours * 3600_000) : null,
          warningIds,
        ]
      );
      await query("DELETE FROM room_members WHERE room_id = $1 AND user_id = $2", [id, data.targetId]);
      await query("UPDATE room_mutes SET lifted_at = now(), lifted_by = $1 WHERE room_id = $2 AND user_id = $3 AND lifted_at IS NULL", [user.id, id, data.targetId]);
      await logAction(
        id,
        user.id,
        "ban",
        data.targetId,
        {
          reason: data.reason,
          durationHours: data.durationHours ?? null,
          warningIds,
        },
        staff
      );
      await notify(id, data.targetId, user.id, "Banimento aplicado", `Você foi banido de “${room.name}”. Motivo: ${cleanText(data.reason, 500)}`);
      await emitRoomEvent(id, "moderation", { roomId: id, action: "ban", targetId: data.targetId });
      return NextResponse.json({ ok: true, banId: ban?.id });
    }

    if (data.action === "unban") {
      if (!isOwner) return NextResponse.json({ error: "Apenas o proprietário pode desbanir." }, { status: 403 });
      const lifted = await query(
        "UPDATE room_bans SET lifted_at = now(), lifted_by = $1 WHERE room_id = $2 AND user_id = $3 AND lifted_at IS NULL RETURNING id",
        [user.id, id, data.targetId]
      );
      if (!lifted[0]) return NextResponse.json({ error: "Este usuário não está banido." }, { status: 409 });
      await logAction(id, user.id, "unban", data.targetId, {}, staff);
      await notify(id, data.targetId, user.id, "Banimento removido", `Você pode solicitar entrada novamente em “${room.name}”.`);
      await emitRoomEvent(id, "moderation", { roomId: id, action: "unban", targetId: data.targetId });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "promote" || data.action === "demote") {
      if (!isOwner) return NextResponse.json({ error: "Apenas o proprietário pode gerenciar administradores." }, { status: 403 });
      if ((targetMembership?.role as string | undefined) === "owner") return NextResponse.json({ error: "O proprietário já possui controle total." }, { status: 409 });
      const role = data.action === "promote" ? "admin" : "member";
      await query("UPDATE room_members SET role = $1 WHERE room_id = $2 AND user_id = $3", [role, id, data.targetId]);
      await logAction(id, user.id, data.action, data.targetId, { role }, staff);
      await notify(
        id,
        data.targetId,
        user.id,
        data.action === "promote" ? "Novo administrador" : "Permissões atualizadas",
        data.action === "promote"
          ? `Você agora é administrador de “${room.name}”.`
          : `Você não é mais administrador de “${room.name}”.`
      );
      await emitRoomEvent(id, "moderation", { roomId: id, action: data.action, targetId: data.targetId });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "kick") {
      if (!isOwner) return NextResponse.json({ error: "Apenas o proprietário pode remover participantes." }, { status: 403 });
      await query("DELETE FROM room_members WHERE room_id = $1 AND user_id = $2 AND role <> 'owner'", [id, data.targetId]);
      await query("UPDATE room_mutes SET lifted_at = now(), lifted_by = $1 WHERE room_id = $2 AND user_id = $3 AND lifted_at IS NULL", [user.id, id, data.targetId]);
      await logAction(id, user.id, "kick", data.targetId, {}, staff);
      await notify(id, data.targetId, user.id, "Removido da sala", `Você foi removido de “${room.name}”.`);
      await emitRoomEvent(id, "moderation", { roomId: id, action: "kick", targetId: data.targetId });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "transfer") {
      if (!isOwner) return NextResponse.json({ error: "Apenas o proprietário pode transferir a sala." }, { status: 403 });
      if (!targetMembership) return NextResponse.json({ error: "Escolha um participante da sala." }, { status: 404 });
      await transaction(async (client) => {
        await client.query("UPDATE rooms SET owner_id = $1 WHERE id = $2", [data.targetId, id]);
        await client.query("UPDATE room_members SET role = 'owner' WHERE room_id = $1 AND user_id = $2", [id, data.targetId]);
        await client.query("UPDATE room_members SET role = 'admin' WHERE room_id = $1 AND user_id = $2", [id, user.id]);
        await client.query(
          "INSERT INTO moderation_logs (room_id,actor_id,action,target_id,details) VALUES ($1,$2,'transfer',$3,$4)",
          [id, user.id, data.targetId, JSON.stringify({ previousOwner: user.id })]
        );
      });
      if (staff) {
        await logRoomOversight(user.id, id, "room:transfer", {
          targetId: data.targetId,
          previousOwner: user.id,
        });
      }
      await notify(id, data.targetId, user.id, "Você agora é proprietário", `A sala “${room.name}” foi transferida para você.`);
      await emitRoomEvent(id, "moderation", { roomId: id, action: "transfer", targetId: data.targetId });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "revokeWarning") {
      if (!isOwner) return NextResponse.json({ error: "Apenas o proprietário pode remover advertências." }, { status: 403 });
      const warning = await one<{ id: string; target_id: string }>(
        "SELECT id,target_id FROM moderation_warnings WHERE id = $1 AND room_id = $2 AND revoked_at IS NULL",
        [data.warningId, id]
      );
      if (!warning) return NextResponse.json({ error: "Advertência não encontrada ou já removida." }, { status: 404 });
      await query(
        "UPDATE moderation_warnings SET revoked_at = now(), revoked_by = $1, revoked_reason = $2 WHERE id = $3",
        [user.id, cleanText(data.reason || "", 300) || null, data.warningId]
      );
      await logAction(id, user.id, "revoke_warning", warning.target_id, { warningId: data.warningId, reason: data.reason }, staff);
      await notify(id, warning.target_id, user.id, "Advertência removida", `Uma advertência recebida em “${room.name}” foi removida pelo proprietário.`);
      await emitRoomEvent(id, "moderation", { roomId: id, action: "revoke_warning", targetId: warning.target_id });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "respondJoin") {
      if (!isOwner) return NextResponse.json({ error: "Apenas o proprietário pode responder pedidos de entrada." }, { status: 403 });
      const joinRequest = await one<{ id: string; user_id: string; status: string; username: string }>(
        `SELECT j.id, j.user_id, j.status, u.username
           FROM room_join_requests j JOIN users u ON u.id = j.user_id
          WHERE j.id = $1 AND j.room_id = $2`,
        [data.requestId, id]
      );
      if (!joinRequest || joinRequest.status !== "pending") {
        return NextResponse.json({ error: "Pedido não encontrado ou já respondido." }, { status: 404 });
      }
      if (data.accept) {
        const count = await one<{ count: string; max_members: number }>(
          "SELECT (SELECT count(*) FROM room_members WHERE room_id = $1)::text AS count, max_members FROM rooms WHERE id = $1",
          [id]
        );
        if (count && Number(count.count) >= count.max_members) {
          return NextResponse.json({ error: "A sala atingiu o limite de participantes." }, { status: 409 });
        }
        await transaction(async (client) => {
          await client.query("INSERT INTO room_members (room_id,user_id,role) VALUES ($1,$2,'member') ON CONFLICT DO NOTHING", [id, joinRequest.user_id]);
          await client.query("UPDATE room_join_requests SET status = 'accepted', reviewed_by = $1, reviewed_at = now() WHERE id = $2", [user.id, data.requestId]);
          await client.query(
            "INSERT INTO room_messages (room_id,author_id,content,kind) VALUES ($1,$2,$3,'system')",
            [id, joinRequest.user_id, `#${joinRequest.username} entrou na sala.`]
          );
        });
        await createNotification({
          userId: joinRequest.user_id,
          actorId: user.id,
          type: "room_approved",
          title: "Entrada aprovada",
          body: `Você foi aceito em “${room.name}”.`,
          entityType: "room",
          entityId: id,
          force: true,
        });
        await emitRoomEvent(id, "room:member_joined", { roomId: id, userId: joinRequest.user_id });
      } else {
        await query("UPDATE room_join_requests SET status = 'declined', reviewed_by = $1, reviewed_at = now() WHERE id = $2", [user.id, data.requestId]);
        await createNotification({
          userId: joinRequest.user_id,
          actorId: user.id,
          type: "room_join_rejected",
          title: "Pedido não aceito",
          body: `Seu pedido para entrar em “${room.name}” não foi aceito.`,
          entityType: "room",
          entityId: id,
          force: true,
        });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const membership = await getMembership(id, user.id);
    const staff = isStaff(user.global_role);
    if (!staff && (!membership || (membership.role !== "owner" && membership.role !== "admin"))) {
      return NextResponse.json({ error: "Apenas a administração pode visualizar este histórico." }, { status: 403 });
    }

    const [warnings, mutes, bans, logs, joinRequests] = await Promise.all([
      query(
        `SELECT w.id, w.reason, w.created_at, w.revoked_at, w.revoked_reason,
                a.username AS admin_username, t.username AS target_username, w.admin_id, w.target_id
           FROM moderation_warnings w
           JOIN users a ON a.id = w.admin_id JOIN users t ON t.id = w.target_id
          WHERE w.room_id = $1 ORDER BY w.created_at DESC LIMIT 200`,
        [id]
      ),
      query(
        `SELECT m.id, m.user_id, m.expires_at, m.created_at, m.reason, u.username AS target_username, a.username AS muted_by_username
           FROM room_mutes m JOIN users u ON u.id = m.user_id JOIN users a ON a.id = m.muted_by
          WHERE m.room_id = $1 AND m.lifted_at IS NULL AND m.expires_at > now() ORDER BY m.expires_at DESC`,
        [id]
      ),
      query(
        `SELECT b.id, b.reason, b.created_at, b.expires_at, b.lifted_at, u.username AS target_username,
                a.username AS banned_by_username, b.user_id
           FROM room_bans b JOIN users u ON u.id = b.user_id JOIN users a ON a.id = b.banned_by
          WHERE b.room_id = $1 AND b.lifted_at IS NULL ORDER BY b.created_at DESC`,
        [id]
      ),
      query(
        `SELECT l.id::text, l.action, l.created_at, l.details, a.username AS actor_username, t.username AS target_username
           FROM moderation_logs l LEFT JOIN users a ON a.id = l.actor_id LEFT JOIN users t ON t.id = l.target_id
          WHERE l.room_id = $1 ORDER BY l.created_at DESC LIMIT 100`,
        [id]
      ),
      query(
        `SELECT j.id, j.created_at, j.status, u.username, u.id AS user_id, p.avatar_url
           FROM room_join_requests j JOIN users u ON u.id = j.user_id JOIN profiles p ON p.user_id = u.id
          WHERE j.room_id = $1 AND j.status = 'pending' ORDER BY j.created_at ASC`,
        [id]
      ),
    ]);

    return NextResponse.json({ warnings, mutes, bans, logs, joinRequests });
  } catch (error) {
    return jsonError(error);
  }
}
