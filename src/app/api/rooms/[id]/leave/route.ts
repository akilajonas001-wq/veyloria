import { NextResponse } from "next/server";
import { assertSameOrigin, jsonError, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { getMembership } from "@/lib/permissions";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    const { id } = await params;
    const membership = await getMembership(id, user.id);
    if (!membership) return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
    if (membership.role === "owner") {
      return NextResponse.json({ error: "O proprietário deve transferir a sala ou excluí-la antes de sair." }, { status: 409 });
    }
    await query("DELETE FROM room_members WHERE room_id = $1 AND user_id = $2", [id, user.id]);
    await query("UPDATE room_mutes SET lifted_at = now(), lifted_by = $1 WHERE room_id = $2 AND user_id = $3 AND lifted_at IS NULL", [user.id, id, user.id]);
    await query(
      "INSERT INTO room_messages (room_id,author_id,content,kind) VALUES ($1,$2,$3,'system')",
      [id, user.id, `#${user.username} saiu da sala.`]
    );
    await emitRoomEvent(id, "room:member_left", { roomId: id, userId: user.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
