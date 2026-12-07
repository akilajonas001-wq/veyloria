import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { FRAME_CATEGORIES } from "@/lib/titles";
import { frameLockedMessage, frameUnlockState, isExclusiveAccess } from "@/lib/frames";

const frameKind = z.enum(["profile", "cover"]).optional().default("profile");

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("equip"), frameId: z.string().uuid(), kind: frameKind }),
  z.object({ action: z.literal("unequip"), kind: frameKind }),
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

type FrameRow = {
  id: string;
  name: string;
  access: string;
  unlock_days: number | null;
  kind: string;
};

async function hasGrant(userId: string, frameId: string) {
  return Boolean(
    await one("SELECT 1 FROM user_frames WHERE user_id = $1 AND frame_id = $2 AND revoked_at IS NULL LIMIT 1", [userId, frameId])
  );
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "equip") {
      const frame = await one<FrameRow>(
        "SELECT id, name, access, unlock_days, kind FROM frames WHERE id = $1 AND is_active = true",
        [data.frameId]
      );
      if (!frame || frame.kind !== data.kind) return NextResponse.json({ error: "Moldura não encontrada." }, { status: 404 });

      const granted = await hasGrant(user.id, frame.id);
      const state = frameUnlockState({
        access: frame.access,
        unlockDays: frame.unlock_days,
        createdAt: user.created_at,
        role: user.global_role,
        granted,
      });
      if (!state.owned) {
        const error = frameLockedMessage({
          access: frame.access,
          unlockDays: frame.unlock_days,
          createdAt: user.created_at,
          role: user.global_role,
          granted,
        });
        return NextResponse.json({ error }, { status: 403 });
      }

      await query(
        `INSERT INTO user_frames (user_id, frame_id, granted_by)
         VALUES ($1, $2, $1)
         ON CONFLICT DO NOTHING`,
        [user.id, data.frameId]
      );
      await query(
        data.kind === "cover"
          ? "UPDATE profiles SET equipped_cover_frame_id = $1 WHERE user_id = $2"
          : "UPDATE profiles SET equipped_frame_id = $1 WHERE user_id = $2",
        [data.frameId, user.id]
      );
      return NextResponse.json({ ok: true });
    }

    if (data.action === "unequip") {
      await query(
        data.kind === "cover"
          ? "UPDATE profiles SET equipped_cover_frame_id = NULL WHERE user_id = $1"
          : "UPDATE profiles SET equipped_frame_id = NULL WHERE user_id = $1",
        [user.id]
      );
      return NextResponse.json({ ok: true });
    }

    if (data.action === "grant") {
      if (!isStaff(user.global_role)) return NextResponse.json({ error: "Apenas a equipe pode conceder molduras." }, { status: 403 });
      const frame = await one<FrameRow>(
        "SELECT id, name, access, unlock_days, kind FROM frames WHERE id = $1 AND is_active = true",
        [data.frameId]
      );
      if (!frame) return NextResponse.json({ error: "Moldura não encontrada." }, { status: 404 });

      // Molduras exclusivas só podem ser concedidas por um fundador, para qualquer viajante.
      if (isExclusiveAccess(frame.access) && user.global_role !== "platform_owner") {
        return NextResponse.json({ error: "Apenas o fundador pode conceder molduras exclusivas." }, { status: 403 });
      }

      const target = await one<{ id: string }>("SELECT id FROM users WHERE id = $1 AND status = 'active'", [data.targetUserId]);
      if (!target) return NextResponse.json({ error: "Viajante não encontrado." }, { status: 404 });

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
      const frame = await one<{ name: string; access: string }>("SELECT name, access FROM frames WHERE id = $1", [data.frameId]);
      if (!frame) return NextResponse.json({ error: "Moldura não encontrada." }, { status: 404 });
      if (isExclusiveAccess(frame.access) && user.global_role !== "platform_owner") {
        return NextResponse.json({ error: "Apenas o fundador pode remover molduras exclusivas." }, { status: 403 });
      }
      await query(
        "UPDATE user_frames SET revoked_at = now(), revoked_by = $1 WHERE user_id = $2 AND frame_id = $3 AND revoked_at IS NULL",
        [user.id, data.userId, data.frameId]
      );
      await query("UPDATE profiles SET equipped_frame_id = NULL WHERE user_id = $1 AND equipped_frame_id = $2", [data.userId, data.frameId]);
      await query("UPDATE profiles SET equipped_cover_frame_id = NULL WHERE user_id = $1 AND equipped_cover_frame_id = $2", [data.userId, data.frameId]);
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
        `INSERT INTO frames (slug,name,category,description,css_class,image_url,is_builtin,created_by,access)
         VALUES ($1,$2,$3,$4,$5,$6,false,$7,'free') RETURNING id`,
        [data.slug, cleanText(data.name, 60), data.category, cleanText(data.description || "", 300), data.cssClass || null, data.imageUrl || null, user.id]
      );
      return NextResponse.json({ ok: true, frameId: frame?.id }, { status: 201 });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
