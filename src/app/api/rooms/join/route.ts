import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query, transaction } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { isBanned } from "@/lib/permissions";

const schema = z.object({ code: z.string().trim().min(4).max(80) });

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const { code } = await parseBody(request, schema);
    const normalized = code.toUpperCase();

    const room = await one<{
      id: string;
      name: string;
      public_id: string;
      invite_code: string;
      is_private: boolean;
      join_policy: string;
      owner_id: string;
      max_members: number;
      member_count: string;
      deleted_at: string | null;
    }>(
      `SELECT r.*, (SELECT count(*) FROM room_members rm WHERE rm.room_id = r.id)::text AS member_count
         FROM rooms r
        WHERE (upper(r.public_id) = $1 OR r.invite_code = $2)
          AND r.deleted_at IS NULL
        LIMIT 1`,
      [normalized, code]
    );
    if (!room) return NextResponse.json({ error: "Sala não encontrada. Confira o ID ou link." }, { status: 404 });
    if (await isBanned(room.id, user.id)) {
      return NextResponse.json({ error: "Você está banido desta sala." }, { status: 403 });
    }
    const existing = await one("SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2", [room.id, user.id]);
    if (existing) return NextResponse.json({ ok: true, roomId: room.id, joined: true, alreadyMember: true });

    const authorizedByCode = room.invite_code === code;
    const invite = await one<{ id: string }>(
      "SELECT id FROM room_invitations WHERE room_id = $1 AND invitee_id = $2 AND status = 'pending'",
      [room.id, user.id]
    );

    if (room.is_private && !authorizedByCode && !invite) {
      return NextResponse.json({ error: "Esta sala é privada. Você precisa de um link de convite." }, { status: 403 });
    }

    if (!room.is_private && room.join_policy === "request" && !authorizedByCode && !invite) {
      const existingRequest = await one<{ id: string }>(
        "SELECT id FROM room_join_requests WHERE room_id = $1 AND user_id = $2 AND status = 'pending'",
        [room.id, user.id]
      );
      if (!existingRequest) {
        await query(
          "INSERT INTO room_join_requests (room_id,user_id) VALUES ($1,$2)",
          [room.id, user.id]
        );
        await createNotification({
          userId: room.owner_id,
          actorId: user.id,
          type: "room_join_request",
          title: "Pedido para entrar na sala",
          body: `#${user.username} deseja entrar em “${room.name}”.`,
          entityType: "room",
          entityId: room.id,
          data: { roomId: room.id },
          force: true,
        });
      }
      return NextResponse.json({ ok: true, pending: true, roomId: room.id });
    }

    if (Number(room.member_count) >= room.max_members) {
      return NextResponse.json({ error: "Esta sala atingiu o limite de participantes." }, { status: 409 });
    }

    await transaction(async (client) => {
      await client.query(
        "INSERT INTO room_members (room_id,user_id,role) VALUES ($1,$2,'member') ON CONFLICT DO NOTHING",
        [room.id, user.id]
      );
      if (invite) {
        await client.query("UPDATE room_invitations SET status = 'accepted', responded_at = now() WHERE id = $1", [invite.id]);
      }
      await client.query(
        "INSERT INTO recent_rooms (user_id,room_id) VALUES ($1,$2) ON CONFLICT (user_id,room_id) DO UPDATE SET last_visited_at = now()",
        [user.id, room.id]
      );
      await client.query(
        "INSERT INTO room_messages (room_id,author_id,content,kind) VALUES ($1,$2,$3,'system')",
        [room.id, user.id, `#${user.username} entrou na sala.`]
      );
    });

    await emitRoomEvent(room.id, "room:member_joined", { roomId: room.id, userId: user.id });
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

    return NextResponse.json({ ok: true, roomId: room.id, joined: true });
  } catch (error) {
    return jsonError(error);
  }
}
