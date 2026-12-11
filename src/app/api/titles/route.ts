import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { sanitizeTitleStyle } from "@/lib/titles";

const styleSchema = z.object({
  color: z.string(),
  font: z.string(),
  effect: z.string(),
  size: z.coerce.number(),
});

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    targetUserId: z.string().uuid().optional(),
    roomId: z.string().uuid().optional(),
    text: z.string().trim().min(1).max(60),
    style: styleSchema,
    reusable: z.boolean().optional().default(false),
  }),
  z.object({ action: z.literal("update"), titleId: z.string().uuid(), text: z.string().trim().min(1).max(60), style: styleSchema }),
  z.object({ action: z.literal("grant"), titleId: z.string().uuid(), targetUserId: z.string().uuid(), roomId: z.string().uuid().optional() }),
  z.object({ action: z.literal("equip"), userTitleId: z.string().uuid() }),
  z.object({ action: z.literal("unequip"), userTitleId: z.string().uuid() }),
  z.object({ action: z.literal("hide"), userTitleId: z.string().uuid() }),
  z.object({ action: z.literal("remove"), userTitleId: z.string().uuid() }),
  z.object({ action: z.literal("revoke"), userTitleId: z.string().uuid() }),
]);

async function canGrantTo(_actorId: string, actorRole: string, _targetId: string, _roomId?: string) {
  return canManageTitles(actorRole);
}

function canManageTitles(role: string) {
  return role === "platform_owner" || role === "admin";
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "create") {
      const targetId = data.targetUserId ?? user.id;
      if (!(await canGrantTo(user.id, user.global_role, targetId, data.roomId))) {
        return NextResponse.json({ error: "Você não tem permissão para conceder títulos a este usuário." }, { status: 403 });
      }
      if (targetId !== user.id && data.roomId) {
        const targetMember = await one("SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2", [data.roomId, targetId]);
        if (!targetMember) return NextResponse.json({ error: "O usuário não participa desta sala." }, { status: 403 });
      }
      const official = canManageTitles(user.global_role);
      const title = await one<{ id: string }>(
        `INSERT INTO titles (text, style, is_official, is_exclusive, owner_user_id, created_by)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [cleanText(data.text, 60), JSON.stringify(sanitizeTitleStyle(data.style)), official, !(official && data.reusable), targetId, user.id]
      );
      if (!title) return NextResponse.json({ error: "Não foi possível criar o título." }, { status: 500 });
      // Criar um título próprio já o equipa, mas nunca passa do limite de 5.
      let autoEquip = targetId === user.id;
      if (autoEquip) {
        const equipped = await one<{ count: string }>(
          "SELECT count(*)::text AS count FROM user_titles WHERE user_id = $1 AND equipped = true AND revoked_at IS NULL",
          [targetId]
        );
        autoEquip = Number(equipped?.count ?? 0) < 5;
      }
      const grant = await one<{ id: string }>(
        `INSERT INTO user_titles (user_id,title_id,granted_by,equipped)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [targetId, title.id, user.id, autoEquip]
      );
      if (targetId !== user.id) {
        await createNotification({
          userId: targetId,
          actorId: user.id,
          type: "title_grant",
          title: "Um título foi concedido a você",
          body: `Você recebeu o título “${cleanText(data.text, 60)}”.`,
          entityType: "title",
          entityId: title.id,
          force: true,
        });
      }
      return NextResponse.json(
        { ok: true, titleId: title.id, userTitleId: grant?.id, equipped: autoEquip },
        { status: 201 }
      );
    }

    if (data.action === "grant") {
      const title = await one<{ id: string; owner_user_id: string | null; is_exclusive: boolean; deleted_at: string | null; text: string }>(
        "SELECT id,owner_user_id,is_exclusive,deleted_at,text FROM titles WHERE id = $1",
        [data.titleId]
      );
      if (!title || title.deleted_at) return NextResponse.json({ error: "Título não encontrado." }, { status: 404 });
      if (!(await canGrantTo(user.id, user.global_role, data.targetUserId, data.roomId))) {
        return NextResponse.json({ error: "Você não pode conceder este título." }, { status: 403 });
      }
      if (title.is_exclusive && title.owner_user_id !== data.targetUserId) {
        return NextResponse.json({ error: "Este título é exclusivo de outro perfil." }, { status: 403 });
      }
      const grant = await one<{ id: string }>(
        `INSERT INTO user_titles (user_id,title_id,granted_by)
         VALUES ($1,$2,$3)
         ON CONFLICT (user_id,title_id) WHERE revoked_at IS NULL DO UPDATE SET hidden = false
         RETURNING id`,
        [data.targetUserId, data.titleId, user.id]
      );
      if (data.targetUserId !== user.id) {
        await createNotification({
          userId: data.targetUserId,
          actorId: user.id,
          type: "title_grant",
          title: "Um título foi concedido a você",
          body: `Você recebeu o título “${title.text}”.`,
          entityType: "title",
          entityId: title.id,
          force: true,
        });
      }
      return NextResponse.json({ ok: true, userTitleId: grant?.id });
    }

    if (data.action === "update") {
      const title = await one<{ id: string; owner_user_id: string | null; created_by: string | null }>(
        "SELECT id,owner_user_id,created_by FROM titles WHERE id = $1 AND deleted_at IS NULL",
        [data.titleId]
      );
      if (!title) return NextResponse.json({ error: "Título não encontrado." }, { status: 404 });
      if (!canManageTitles(user.global_role)) {
        return NextResponse.json({ error: "Apenas o dono ou administradores podem editar títulos." }, { status: 403 });
      }
      await query(
        "UPDATE titles SET text = $1, style = $2, updated_at = now() WHERE id = $3",
        [cleanText(data.text, 60), JSON.stringify(sanitizeTitleStyle(data.style)), data.titleId]
      );
      return NextResponse.json({ ok: true });
    }

    if (data.action === "equip") {
      const owned = await one<{ id: string; title_id: string }>(
        "SELECT id,title_id FROM user_titles WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL",
        [data.userTitleId, user.id]
      );
      if (!owned) return NextResponse.json({ error: "Você não possui este título." }, { status: 404 });
      const count = await one<{ count: string }>(
        "SELECT count(*)::text AS count FROM user_titles WHERE user_id = $1 AND equipped = true AND revoked_at IS NULL",
        [user.id]
      );
      if (Number(count?.count ?? 0) >= 5) {
        return NextResponse.json({ error: "Você pode exibir no máximo 5 títulos equipados." }, { status: 409 });
      }
      await query("UPDATE user_titles SET equipped = true, hidden = false WHERE id = $1", [data.userTitleId]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "unequip") {
      await query("UPDATE user_titles SET equipped = false WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL", [data.userTitleId, user.id]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "hide") {
      await query("UPDATE user_titles SET hidden = true, equipped = false WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL", [data.userTitleId, user.id]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "remove") {
      const owned = await one<{ id: string; title_id: string; owner_user_id: string | null; created_by: string | null; is_official: boolean }>(
        `SELECT ut.id, ut.title_id, t.owner_user_id, t.created_by, t.is_official
           FROM user_titles ut JOIN titles t ON t.id = ut.title_id
          WHERE ut.id = $1 AND ut.user_id = $2 AND ut.revoked_at IS NULL`,
        [data.userTitleId, user.id]
      );
      if (!owned) return NextResponse.json({ error: "Título não encontrado." }, { status: 404 });
      if (owned.owner_user_id === user.id && owned.created_by === user.id && !owned.is_official) {
        const holders = await one<{ count: string }>(
          "SELECT count(*)::text AS count FROM user_titles WHERE title_id = $1 AND revoked_at IS NULL",
          [owned.title_id]
        );
        if (Number(holders?.count ?? 0) <= 1) {
          await query("UPDATE titles SET deleted_at = now() WHERE id = $1", [owned.title_id]);
        }
      }
      await query("UPDATE user_titles SET revoked_at = now(), revoked_by = $1, equipped = false WHERE id = $2", [user.id, data.userTitleId]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "revoke") {
      const target = await one<{ id: string; user_id: string; title_id: string; created_by: string | null; text: string }>(
        `SELECT ut.id, ut.user_id, ut.title_id, t.created_by, t.text
           FROM user_titles ut JOIN titles t ON t.id = ut.title_id
          WHERE ut.id = $1 AND ut.revoked_at IS NULL`,
        [data.userTitleId]
      );
      if (!target) return NextResponse.json({ error: "Título não encontrado." }, { status: 404 });
      if (!canManageTitles(user.global_role)) {
        return NextResponse.json({ error: "Apenas o dono ou administradores podem revogar títulos." }, { status: 403 });
      }
      await query("UPDATE user_titles SET revoked_at = now(), revoked_by = $1, equipped = false WHERE id = $2", [user.id, data.userTitleId]);
      await createNotification({
        userId: target.user_id,
        actorId: user.id,
        type: "title_revoke",
        title: "Um título foi removido",
        body: `O título “${target.text}” foi removido do seu perfil.`,
        entityType: "title",
        entityId: target.title_id,
        force: true,
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
