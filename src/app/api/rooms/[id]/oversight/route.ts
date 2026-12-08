import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, jsonError, parseBody, requireApiUser, isStaff } from "@/lib/api";
import { transaction } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { getMembership, getRoom } from "@/lib/permissions";
import { logRoomOversight } from "@/lib/oversight";

type Params = { params: Promise<{ id: string }> };

const schema = z.object({
  action: z.literal("join"),
  note: z.string().max(300).optional(),
});

export async function POST(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    if (!isStaff(user.global_role)) throw new ApiError(403, "Acesso restrito à equipe.");
    const { id } = await params;
    const data = await parseBody(request, schema);
    const room = await getRoom(id);

    const existing = await getMembership(id, user.id);
    if (existing) return NextResponse.json({ ok: true, joined: true, alreadyMember: true });

    await transaction(async (client) => {
      await client.query(
        "INSERT INTO room_members (room_id,user_id,role) VALUES ($1,$2,'member') ON CONFLICT DO NOTHING",
        [room.id, user.id]
      );
      await client.query(
        "INSERT INTO recent_rooms (user_id,room_id) VALUES ($1,$2) ON CONFLICT (user_id,room_id) DO UPDATE SET last_visited_at = now()",
        [user.id, room.id]
      );
      // A partir daqui a entrada é intencional e visível, como a de qualquer
      // viajante. O modo silencioso só existe enquanto não há membership.
      await client.query(
        "INSERT INTO room_messages (room_id,author_id,content,kind) VALUES ($1,$2,$3,'system')",
        [room.id, user.id, `#${user.username} entrou na sala.`]
      );
    });

    await logRoomOversight(user.id, room.id, "room:oversight_join", {
      note: cleanText(data.note ?? "", 300) || null,
    });
    await createNotification({
      userId: room.owner_id,
      actorId: user.id,
      type: "room_join",
      title: "Novo viajante na sala",
      body: `#${user.username} entrou em “${room.name}”.`,
      entityType: "room",
      entityId: room.id,
      data: { roomId: room.id },
      force: true,
    });
    await emitRoomEvent(room.id, "room:member_joined", { roomId: room.id, userId: user.id });

    return NextResponse.json({ ok: true, joined: true });
  } catch (error) {
    return jsonError(error);
  }
}
