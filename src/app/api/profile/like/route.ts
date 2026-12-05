import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { areBlocked } from "@/lib/permissions";
import { createNotification } from "@/lib/notifications";

const schema = z.object({ targetUserId: z.string().uuid() });

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const { targetUserId } = await parseBody(request, schema);
    if (targetUserId === user.id) return NextResponse.json({ error: "Você não pode curtir o próprio perfil." }, { status: 400 });
    if (await areBlocked(user.id, targetUserId)) return NextResponse.json({ error: "Não é possível curtir este perfil." }, { status: 403 });
    const target = await one("SELECT 1 FROM users WHERE id = $1 AND status = 'active'", [targetUserId]);
    if (!target) return NextResponse.json({ error: "Perfil não encontrado." }, { status: 404 });

    const existing = await one("SELECT 1 FROM profile_likes WHERE profile_user_id = $1 AND user_id = $2", [targetUserId, user.id]);
    if (existing) {
      await query("DELETE FROM profile_likes WHERE profile_user_id = $1 AND user_id = $2", [targetUserId, user.id]);
    } else {
      await query("INSERT INTO profile_likes (profile_user_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [targetUserId, user.id]);
      await createNotification({
        userId: targetUserId,
        actorId: user.id,
        type: "profile_like",
        title: "Seu perfil recebeu uma curtida",
        body: `#${user.username} admirou sua história.`,
        entityType: "profile",
        entityId: targetUserId,
        force: true,
      });
    }
    const count = await one<{ count: string }>("SELECT count(*)::text AS count FROM profile_likes WHERE profile_user_id = $1", [targetUserId]);
    return NextResponse.json({ ok: true, liked: !existing, likeCount: Number(count?.count ?? 0) });
  } catch (error) {
    return jsonError(error);
  }
}
