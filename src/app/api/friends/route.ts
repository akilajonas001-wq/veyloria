import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query, transaction } from "@/lib/db";
import { assertCanFriendRequest } from "@/lib/permissions";
import { createNotification } from "@/lib/notifications";
import { emitEvent } from "@/lib/events";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("respond"), friendshipId: z.string().uuid(), accept: z.boolean() }),
  z.object({ action: z.literal("remove"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("block"), targetId: z.string().uuid() }),
  z.object({ action: z.literal("unblock"), targetId: z.string().uuid() }),
]);

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "request") {
      await assertCanFriendRequest(user, data.targetId);
      const existing = await one<{ id: string; status: string; requester_id: string }>(
        `SELECT id,status,requester_id FROM friendships
          WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))
            AND status IN ('pending','accepted')
          ORDER BY created_at DESC LIMIT 1`,
        [user.id, data.targetId]
      );
      if (existing?.status === "accepted") return NextResponse.json({ error: "Vocês já são amigos." }, { status: 409 });
      if (existing?.status === "pending") {
        if (existing.requester_id === user.id) return NextResponse.json({ error: "Solicitação já enviada." }, { status: 409 });
        return NextResponse.json({ error: "Este usuário já enviou uma solicitação para você. Confira suas notificações." }, { status: 409 });
      }
      const friendship = await one<{ id: string }>(
        "INSERT INTO friendships (requester_id,addressee_id) VALUES ($1,$2) RETURNING id",
        [user.id, data.targetId]
      );
      await createNotification({
        userId: data.targetId,
        actorId: user.id,
        type: "friend_request",
        title: "Nova solicitação de amizade",
        body: `#${user.username} quer caminhar ao seu lado.`,
        entityType: "friendship",
        entityId: friendship?.id ?? null,
        data: { friendshipId: friendship?.id, requesterId: user.id },
        force: true,
      });
      return NextResponse.json({ ok: true, friendshipId: friendship?.id });
    }

    if (data.action === "respond") {
      const friendship = await one<{ id: string; requester_id: string; addressee_id: string; status: string }>(
        "SELECT id,requester_id,addressee_id,status FROM friendships WHERE id = $1",
        [data.friendshipId]
      );
      if (!friendship) return NextResponse.json({ error: "Solicitação não encontrada." }, { status: 404 });
      if (friendship.addressee_id !== user.id) return NextResponse.json({ error: "Esta solicitação não é sua." }, { status: 403 });
      if (friendship.status !== "pending") return NextResponse.json({ error: "Esta solicitação já foi respondida." }, { status: 409 });
      await query(
        "UPDATE friendships SET status = $1, responded_at = now() WHERE id = $2",
        [data.accept ? "accepted" : "declined", data.friendshipId]
      );
      if (data.accept) {
        await createNotification({
          userId: friendship.requester_id,
          actorId: user.id,
          type: "friend_accept",
          title: "Solicitação aceita",
          body: `#${user.username} aceitou sua amizade.`,
          entityType: "friendship",
          entityId: friendship.id,
          force: true,
        });
        await emitEvent({ userId: friendship.requester_id, type: "friend:accepted", payload: { by: user.id } });
      }
      return NextResponse.json({ ok: true });
    }

    if (data.action === "remove") {
      await query(
        `DELETE FROM friendships
          WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)`,
        [user.id, data.targetId]
      );
      return NextResponse.json({ ok: true });
    }

    if (data.action === "block") {
      if (data.targetId === user.id) return NextResponse.json({ error: "Você não pode bloquear a si mesmo." }, { status: 400 });
      await transaction(async (client) => {
        await client.query(
          "INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
          [user.id, data.targetId]
        );
        await client.query(
          `UPDATE friendships SET status = 'cancelled', responded_at = now()
            WHERE status IN ('pending','accepted')
              AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))`,
          [user.id, data.targetId]
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "unblock") {
      await query("DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2", [user.id, data.targetId]);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
