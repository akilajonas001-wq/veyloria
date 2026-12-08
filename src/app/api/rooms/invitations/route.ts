import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query, transaction } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { assertCanInvite, isBanned, getMembership } from "@/lib/permissions";

const createSchema = z.object({
  action: z.literal("invite"),
  roomId: z.string().uuid(),
  inviteeId: z.string().uuid(),
});

const respondSchema = z.object({
  action: z.enum(["accept", "decline"]),
  invitationId: z.string().uuid(),
});

const schema = z.union([createSchema, respondSchema]);

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "invite") {
      const membership = await getMembership(data.roomId, user.id);
      if (!membership && !isStaff(user.global_role)) {
        return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
      }
      if (membership && membership.role !== "owner" && membership.role !== "admin" && !isStaff(user.global_role)) {
        return NextResponse.json({ error: "Apenas administradores da sala podem convidar." }, { status: 403 });
      }
      const room = await one<{ id: string; name: string; is_private: boolean; deleted_at: string | null; owner_id: string }>(
        "SELECT id,name,is_private,deleted_at,owner_id FROM rooms WHERE id = $1",
        [data.roomId]
      );
      if (!room || room.deleted_at) return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });
      if (data.inviteeId === user.id) return NextResponse.json({ error: "Você já está na sala." }, { status: 400 });
      const alreadyMember = await getMembership(data.roomId, data.inviteeId);
      if (alreadyMember) return NextResponse.json({ error: "Este usuário já participa da sala." }, { status: 409 });
      if (await isBanned(data.roomId, data.inviteeId)) {
        return NextResponse.json({ error: "Este usuário está banido da sala." }, { status: 409 });
      }
      await assertCanInvite(user, data.inviteeId);

      const invitation = await one<{ id: string }>(
        `INSERT INTO room_invitations (room_id, inviter_id, invitee_id)
         VALUES ($1,$2,$3)
         ON CONFLICT (room_id, invitee_id) WHERE status = 'pending'
         DO UPDATE SET inviter_id = EXCLUDED.inviter_id, created_at = now()
         RETURNING id`,
        [data.roomId, user.id, data.inviteeId]
      );
      await createNotification({
        userId: data.inviteeId,
        actorId: user.id,
        type: "room_invite",
        title: "Convite para uma sala",
        body: `#${user.username} convidou você para “${room.name}”.`,
        entityType: "room_invitation",
        entityId: invitation?.id ?? null,
        data: { roomId: data.roomId, invitationId: invitation?.id, roomName: room.name },
        force: true,
      });
      return NextResponse.json({ ok: true, invitationId: invitation?.id });
    }

    const invitation = await one<{
      id: string;
      room_id: string;
      inviter_id: string;
      invitee_id: string;
      status: string;
      room_name: string;
      is_private: boolean;
      owner_id: string;
      max_members: number;
      member_count: string;
      deleted_at: string | null;
    }>(
      `SELECT i.id, i.room_id, i.inviter_id, i.invitee_id, i.status,
              r.name AS room_name, r.is_private, r.owner_id, r.max_members, r.deleted_at,
              (SELECT count(*) FROM room_members rm WHERE rm.room_id = r.id)::text AS member_count
         FROM room_invitations i JOIN rooms r ON r.id = i.room_id
        WHERE i.id = $1 LIMIT 1`,
      [data.invitationId]
    );
    if (!invitation) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404 });
    if (invitation.invitee_id !== user.id) return NextResponse.json({ error: "Este convite não é seu." }, { status: 403 });
    if (invitation.status !== "pending") return NextResponse.json({ error: "Este convite já foi respondido." }, { status: 409 });

    if (data.action === "decline") {
      await query("UPDATE room_invitations SET status = 'declined', responded_at = now() WHERE id = $1", [data.invitationId]);
      await createNotification({
        userId: invitation.inviter_id,
        actorId: user.id,
        type: "room_invite_declined",
        title: "Convite recusado",
        body: `#${user.username} recusou o convite para “${invitation.room_name}”.`,
        entityType: "room",
        entityId: invitation.room_id,
        force: true,
      });
      return NextResponse.json({ ok: true, declined: true });
    }

    if (invitation.deleted_at) return NextResponse.json({ error: "Esta sala não existe mais." }, { status: 404 });
    if (await isBanned(invitation.room_id, user.id)) {
      return NextResponse.json({ error: "Você está banido desta sala." }, { status: 403 });
    }
    const existing = await getMembership(invitation.room_id, user.id);
    if (!existing && Number(invitation.member_count) >= invitation.max_members) {
      return NextResponse.json({ error: "A sala atingiu o limite de participantes." }, { status: 409 });
    }

    await transaction(async (client) => {
      await client.query(
        "INSERT INTO room_members (room_id,user_id,role) VALUES ($1,$2,'member') ON CONFLICT DO NOTHING",
        [invitation.room_id, user.id]
      );
      await client.query("UPDATE room_invitations SET status = 'accepted', responded_at = now() WHERE id = $1", [data.invitationId]);
      await client.query(
        "INSERT INTO recent_rooms (user_id,room_id) VALUES ($1,$2) ON CONFLICT (user_id,room_id) DO UPDATE SET last_visited_at = now()",
        [user.id, invitation.room_id]
      );
      await client.query(
        "INSERT INTO room_messages (room_id,author_id,content,kind) VALUES ($1,$2,$3,'system')",
        [invitation.room_id, user.id, `#${user.username} entrou na sala.`]
      );
    });

    await emitRoomEvent(invitation.room_id, "room:member_joined", { roomId: invitation.room_id, userId: user.id });
    await createNotification({
      userId: invitation.inviter_id,
      actorId: user.id,
      type: "room_invite_accepted",
      title: "Convite aceito",
      body: `#${user.username} entrou em “${invitation.room_name}”.`,
      entityType: "room",
      entityId: invitation.room_id,
      data: { roomId: invitation.room_id },
      force: true,
    });
    return NextResponse.json({ ok: true, roomId: invitation.room_id });
  } catch (error) {
    return jsonError(error);
  }
}
