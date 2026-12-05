import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { getMembership } from "@/lib/permissions";

const schema = z.object({
  targetType: z.enum(["room", "profile"]),
  targetId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.targetType === "room") {
      const room = await one<{ id: string; is_private: boolean; deleted_at: string | null }>(
        "SELECT id,is_private,deleted_at FROM rooms WHERE id = $1",
        [data.targetId]
      );
      if (!room || room.deleted_at) return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });
      if (room.is_private && !(await getMembership(data.targetId, user.id))) {
        return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });
      }
    } else {
      const target = await one("SELECT 1 FROM users WHERE id = $1 AND status = 'active'", [data.targetId]);
      if (!target) return NextResponse.json({ error: "Perfil não encontrado." }, { status: 404 });
    }

    const existing = await one(
      "SELECT 1 FROM favorites WHERE user_id = $1 AND target_type = $2 AND target_id = $3",
      [user.id, data.targetType, data.targetId]
    );
    if (existing) {
      await query("DELETE FROM favorites WHERE user_id = $1 AND target_type = $2 AND target_id = $3", [user.id, data.targetType, data.targetId]);
      return NextResponse.json({ ok: true, favorite: false });
    }
    await query("INSERT INTO favorites (user_id,target_type,target_id) VALUES ($1,$2,$3)", [user.id, data.targetType, data.targetId]);
    return NextResponse.json({ ok: true, favorite: true });
  } catch (error) {
    return jsonError(error);
  }
}
