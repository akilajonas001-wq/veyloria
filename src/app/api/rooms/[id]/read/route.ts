import { NextResponse } from "next/server";
import { assertSameOrigin, jsonError, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";
import { requireRoomMember } from "@/lib/permissions";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    const { id } = await params;
    await requireRoomMember(id, user.id);
    await query("UPDATE room_members SET last_read_at = now() WHERE room_id = $1 AND user_id = $2", [id, user.id]);
    await query(
      "INSERT INTO recent_rooms (user_id,room_id) VALUES ($1,$2) ON CONFLICT (user_id,room_id) DO UPDATE SET last_visited_at = now()",
      [user.id, id]
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
