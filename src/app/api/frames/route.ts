import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { FRAME_CATEGORIES } from "@/lib/titles";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("equip"), frameId: z.string().uuid() }),
  z.object({ action: z.literal("unequip") }),
  z.object({ action: z.literal("grant"), frameId: z.string().uuid(), targetUserId: z.string().uuid() }),
  z.object({ action: z.literal("revoke"), userId: z.string().uuid(), frameId: z.string().uuid() }),
  z.object({
    action: z.literal("create"),
    slug: z.string().trim().min(3).max(50).regex(/^[a-z0-9-]+$/, "Use letras minúsculas, números e hífen."),
    name: z.string().trim().min(2).max(60),
    category: z.enum(FRAME_CATEGORIES),
    description: z.string().max(300).optional().default(""),
    cssClass: z.string().max(80).optional().default(""),
    imageUrl: z.string().max(500).optional().nullable(),
  }),
]);

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "equip") {
      const frame = await one<{ id: string }>(
        "SELECT id FROM frames WHERE id = $1 AND is_active = true AND (owner_only = false OR $2::boolean)",
        [data.frameId, user.global_role === "platform_owner"]
      );
      if (!frame) return NextResponse.json({ error: "Moldura não encontrada." }, { status: 404 });
      await query(
        `INSERT INTO user_frames (user_id, frame_id, granted_by)
         VALUES ($1, $2, $1)
         ON CONFLICT DO NOTHING`,
        [user.id, data.frameId]
      );
      await query("UPDATE profiles SET equipped_frame_id = $1 WHERE user_id = $2", [data.frameId, user.id]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "unequip") {
      await query("UPDATE profiles SET equipped_frame_id = NULL WHERE user_id = $1", [user.id]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "grant") {
      if (!isStaff(user.global_role)) return NextResponse.json({ error: "Apenas a equipe pode conceder molduras." }, { status: 403 });
      const frame = await one<{ id: string; name: string; owner_only: boolean }>(
        "SELECT id,name,owner_only FROM frames WHERE id = $1 AND is_active = true",
        [data.frameId]
      );
      if (!frame) return NextResponse.json({ error: "Moldura não encontrada." }, { status: 404 });
      if (frame.owner_only) {
        if (user.global_role !== "platform_owner") {
          return NextResponse.json({ error: "Apenas o dono da plataforma pode conceder molduras exclusivas." }, { status: 403 });
        }
        const targetOwner = await one("SELECT 1 FROM users WHERE id = $1 AND global_role = 'platform_owner'", [data.targetUserId]);
        if (!targetOwner) {
          return NextResponse.json({ error: "Molduras exclusivas só podem ser concedidas a donos da plataforma." }, { status: 403 });
        }
      }
      await query(
        `INSERT INTO user_frames (user_id,frame_id,granted_by) VALUES ($1,$2,$3)
         ON CONFLICT (user_id,frame_id) WHERE revoked_at IS NULL DO UPDATE SET granted_by = EXCLUDED.granted_by, granted_at = now()`,
        [data.targetUserId, data.frameId, user.id]
      );
      await createNotification({
        userId: data.targetUserId,
        actorId: user.id,
        type: "frame_grant",
        title: "Uma moldura foi concedida a você",
        body: `A moldura “${frame.name}” foi adicionada ao seu inventário.`,
        entityType: "frame",
        entityId: frame.id,
        force: true,
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "revoke") {
      if (!isStaff(user.global_role)) return NextResponse.json({ error: "Apenas a equipe pode remover molduras." }, { status: 403 });
      const frame = await one<{ owner_only: boolean }>("SELECT owner_only FROM frames WHERE id = $1", [data.frameId]);
      if (frame?.owner_only && user.global_role !== "platform_owner") {
        return NextResponse.json({ error: "Apenas o dono da plataforma pode remover molduras exclusivas." }, { status: 403 });
      }
      await query(
        "UPDATE user_frames SET revoked_at = now(), revoked_by = $1 WHERE user_id = $2 AND frame_id = $3 AND revoked_at IS NULL",
        [user.id, data.userId, data.frameId]
      );
      await query("UPDATE profiles SET equipped_frame_id = NULL WHERE user_id = $1 AND equipped_frame_id = $2", [data.userId, data.frameId]);
      await createNotification({
        userId: data.userId,
        actorId: user.id,
        type: "frame_revoke",
        title: "Uma moldura foi removida",
        body: "Uma moldura foi removida do seu inventário pela equipe de Veyloria.",
        entityType: "frame",
        entityId: data.frameId,
        force: true,
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "create") {
      if (!isStaff(user.global_role)) return NextResponse.json({ error: "Apenas a equipe pode criar molduras." }, { status: 403 });
      const frame = await one<{ id: string }>(
        `INSERT INTO frames (slug,name,category,description,css_class,image_url,is_builtin,created_by)
         VALUES ($1,$2,$3,$4,$5,$6,false,$7) RETURNING id`,
        [data.slug, cleanText(data.name, 60), data.category, cleanText(data.description || "", 300), data.cssClass || null, data.imageUrl || null, user.id]
      );
      if (frame) {
        await query(
          `INSERT INTO user_frames (user_id, frame_id)
           SELECT u.id, $1 FROM users u
           ON CONFLICT DO NOTHING`,
          [frame.id]
        );
      }
      return NextResponse.json({ ok: true, frameId: frame?.id }, { status: 201 });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
