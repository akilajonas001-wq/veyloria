import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { deleteImage } from "@/lib/storage";
import { normalizeAccent } from "@/lib/profile-color";
import { frameLockedMessage, frameUnlockState } from "@/lib/frames";

const schema = z.object({
  rpgName: z.string().trim().max(40).nullable().optional(),
  statusText: z.string().trim().max(140).nullable().optional(),
  bio: z.string().max(3000).optional(),
  avatarUrl: z.string().max(500).nullable().optional(),
  coverUrl: z.string().max(500).nullable().optional(),
  avatarFraming: z.object({
    x: z.coerce.number().min(0).max(100),
    y: z.coerce.number().min(0).max(100),
    zoom: z.coerce.number().min(1).max(3),
  }).optional(),
  coverPosition: z.coerce.number().int().min(0).max(100).optional(),
  accentColor: z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).optional(),
  equippedFrameId: z.string().uuid().nullable().optional(),
});

function validUpload(value: string | null) {
  return value === null || value.startsWith("/uploads/");
}

export async function PATCH(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);
    const current = await one<{ avatar_url: string | null; cover_url: string | null }>(
      "SELECT avatar_url, cover_url FROM profiles WHERE user_id = $1",
      [user.id]
    );
    if (!current) return NextResponse.json({ error: "Perfil não encontrado." }, { status: 404 });
    if (data.avatarUrl !== undefined && !validUpload(data.avatarUrl)) return NextResponse.json({ error: "Avatar inválido." }, { status: 422 });
    if (data.coverUrl !== undefined && !validUpload(data.coverUrl)) return NextResponse.json({ error: "Capa inválida." }, { status: 422 });

    if (data.equippedFrameId) {
      const frame = await one<{ id: string; access: string; unlock_days: number | null }>(
        "SELECT id, access, unlock_days FROM frames WHERE id = $1 AND is_active = true AND kind = 'profile'",
        [data.equippedFrameId]
      );
      if (!frame) return NextResponse.json({ error: "Moldura não encontrada." }, { status: 404 });
      const granted = Boolean(
        await one("SELECT 1 FROM user_frames WHERE user_id = $1 AND frame_id = $2 AND revoked_at IS NULL LIMIT 1", [user.id, frame.id])
      );
      const state = frameUnlockState({
        access: frame.access,
        unlockDays: frame.unlock_days,
        createdAt: user.created_at,
        role: user.global_role,
        granted,
      });
      if (!state.owned) {
        return NextResponse.json(
          {
            error: frameLockedMessage({
              access: frame.access,
              unlockDays: frame.unlock_days,
              createdAt: user.created_at,
              role: user.global_role,
              granted,
            }),
          },
          { status: 403 }
        );
      }
      await query(
        `INSERT INTO user_frames (user_id, frame_id, granted_by)
         VALUES ($1, $2, $1)
         ON CONFLICT DO NOTHING`,
        [user.id, data.equippedFrameId]
      );
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    let index = 1;
    const add = (column: string, value: unknown) => { fields.push(`${column} = $${index}`); values.push(value); index += 1; };
    if (data.rpgName !== undefined) add("rpg_name", data.rpgName ? cleanText(data.rpgName, 40) : null);
    if (data.statusText !== undefined) add("status_text", data.statusText ? cleanText(data.statusText, 140) : null);
    if (data.bio !== undefined) add("bio", cleanText(data.bio, 3000));
    if (data.avatarUrl !== undefined) add("avatar_url", data.avatarUrl);
    if (data.coverUrl !== undefined) add("cover_url", data.coverUrl);
    if (data.avatarFraming !== undefined) add("avatar_framing", JSON.stringify(data.avatarFraming));
    if (data.coverPosition !== undefined) add("cover_position", data.coverPosition);
    if (data.accentColor !== undefined) add("accent_color", normalizeAccent(data.accentColor));
    if (data.equippedFrameId !== undefined) add("equipped_frame_id", data.equippedFrameId);
    if (!fields.length) return NextResponse.json({ ok: true });

    values.push(user.id);
    await query(`UPDATE profiles SET ${fields.join(", ")}, updated_at = now() WHERE user_id = $${index}`, values);

    if (data.avatarUrl !== undefined && current.avatar_url && current.avatar_url !== data.avatarUrl) await deleteImage(current.avatar_url);
    if (data.coverUrl !== undefined && current.cover_url && current.cover_url !== data.coverUrl) await deleteImage(current.cover_url);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
