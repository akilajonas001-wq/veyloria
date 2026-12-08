import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { emitRoomEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { getMembership } from "@/lib/permissions";
import { screenContent } from "@/lib/moderation";
import { logRoomOversight } from "@/lib/oversight";

type Params = { params: Promise<{ id: string }> };

const imageUrl = z.string().max(500).nullable().optional();

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: z.string().trim().min(3, "O nome da sub-sala deve ter pelo menos 3 caracteres.").max(60, "Nome longo demais."),
    description: z.string().max(1200, "O guia deve ter no máximo 1200 caracteres.").optional().default(""),
    imageUrl,
    coverUrl: imageUrl,
  }),
  z.object({ action: z.literal("approve"), subroomId: z.string().uuid() }),
  z.object({ action: z.literal("reject"), subroomId: z.string().uuid(), reason: z.string().max(300).optional().default("") }),
  z.object({ action: z.literal("delete"), subroomId: z.string().uuid() }),
  z.object({ action: z.literal("cancel"), subroomId: z.string().uuid() }),
]);

type SubroomRow = {
  id: string;
  room_id: string;
  name: string;
  description: string;
  image_url: string | null;
  cover_url: string | null;
  status: "active" | "pending" | "rejected";
  created_by: string;
  created_by_username: string;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
};

const selectFields = `s.id, s.room_id, s.name, s.description, s.image_url, s.cover_url,
  s.status, s.created_by, u.username AS created_by_username, s.reviewed_at,
  s.rejection_reason, s.created_at`;

function assertImage(value: string | null | undefined) {
  if (value && !value.startsWith("/uploads/")) {
    throw new Error("Endereço de imagem inválido.");
  }
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const membership = await getMembership(id, user.id);
    const staff = isStaff(user.global_role);
    if (!membership && !staff) return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
    const isOwner = membership?.role === "owner" || staff;

    const subrooms = await query<SubroomRow>(
      `SELECT ${selectFields}
         FROM room_subrooms s
         JOIN users u ON u.id = s.created_by
        WHERE s.room_id = $1
          AND s.deleted_at IS NULL
          AND (
            s.status = 'active'
            OR (s.status = 'pending' AND ($3::boolean OR s.created_by = $2))
            OR (s.status = 'rejected' AND s.created_by = $2)
          )
        ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
                 s.created_at ASC`,
      [id, user.id, isOwner]
    );

    return NextResponse.json({ subrooms });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const data = await parseBody(request, schema);

    const room = await one<{ name: string; owner_id: string }>(
      "SELECT name, owner_id FROM rooms WHERE id = $1 AND deleted_at IS NULL",
      [id]
    );
    if (!room) return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });

    if (data.action === "create") {
      const membership = await getMembership(id, user.id);
      const staff = isStaff(user.global_role);
      if (!membership && !staff) return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
      const direct = membership?.role === "owner" || membership?.role === "admin" || staff;
      const name = cleanText(data.name, 60);
      const description = cleanText(data.description ?? "", 1200);
      if (name.length < 3) return NextResponse.json({ error: "O nome da sub-sala deve ter pelo menos 3 caracteres." }, { status: 422 });
      try {
        assertImage(data.imageUrl);
        assertImage(data.coverUrl);
      } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : "Imagem inválida." }, { status: 422 });
      }

      const duplicate = await one<{ id: string }>(
        `SELECT id FROM room_subrooms
          WHERE room_id = $1 AND deleted_at IS NULL
            AND status IN ('active', 'pending') AND lower(name) = lower($2)
          LIMIT 1`,
        [id, name]
      );
      if (duplicate) {
        return NextResponse.json({ error: "Já existe uma sub-sala com esse nome nesta sala." }, { status: 409 });
      }

      const inserted = await one<{ id: string }>(
        `INSERT INTO room_subrooms (room_id, name, description, image_url, cover_url, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id`,
        [id, name, description, data.imageUrl || null, data.coverUrl || null, direct ? "active" : "pending", user.id]
      );
      const subroom = inserted
        ? await one<SubroomRow>(
            `SELECT ${selectFields}
               FROM room_subrooms s
               JOIN users u ON u.id = s.created_by
              WHERE s.id = $1`,
            [inserted.id]
          )
        : null;

      if (!direct && subroom) {
        await createNotification({
          userId: room.owner_id,
          actorId: user.id,
          type: "room_subroom_request",
          title: "Pedido de sub-sala",
          body: `#${user.username} quer criar “${name}” em “${room.name}”.`,
          entityType: "room",
          entityId: id,
          data: { roomId: id, subroomId: subroom.id },
        });
      }

      if (subroom) {
        await screenContent({
          targetType: "subroom",
          targetId: subroom.id,
          name,
          description,
          parentRoomId: id,
        }).catch((error) => console.error("Falha na triagem automática de sub-sala.", error));
      }

      if (staff) {
        await logRoomOversight(user.id, id, "room:subroom_create", {
          subroomId: subroom?.id ?? null,
          name,
          status: subroom?.status ?? null,
        });
      }

      await emitRoomEvent(id, "room:subrooms", {
        roomId: id,
        subroomId: subroom?.id,
        status: subroom?.status,
      });

      return NextResponse.json({ subroom, pending: !direct }, { status: 201 });
    }

    if (data.action === "cancel") {
      const membership = await getMembership(id, user.id);
      if (!membership) return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
      const subroom = await one<{ id: string; name: string; created_by: string; status: string }>(
        "SELECT id, name, created_by, status FROM room_subrooms WHERE id = $1 AND room_id = $2 AND deleted_at IS NULL",
        [data.subroomId, id]
      );
      if (!subroom) return NextResponse.json({ error: "Sub-sala não encontrada." }, { status: 404 });
      if (subroom.created_by !== user.id) {
        return NextResponse.json({ error: "Você só pode cancelar seus próprios pedidos." }, { status: 403 });
      }
      if (subroom.status !== "pending" && subroom.status !== "rejected") {
        return NextResponse.json({ error: "Este pedido não pode ser removido." }, { status: 409 });
      }
      await query("DELETE FROM room_subrooms WHERE id = $1 AND room_id = $2", [data.subroomId, id]);
      await emitRoomEvent(id, "room:subrooms", { roomId: id, subroomId: data.subroomId, status: "deleted" });
      return NextResponse.json({ ok: true });
    }

    if (room.owner_id !== user.id && !isStaff(user.global_role)) {
      return NextResponse.json({ error: "Apenas o proprietário ou a equipe pode fazer isso." }, { status: 403 });
    }

    const subroom = await one<SubroomRow>(
      `SELECT ${selectFields}
         FROM room_subrooms s
         JOIN users u ON u.id = s.created_by
        WHERE s.id = $1 AND s.room_id = $2 AND s.deleted_at IS NULL`,
      [data.subroomId, id]
    );
    if (!subroom) return NextResponse.json({ error: "Sub-sala não encontrada." }, { status: 404 });

    if (data.action === "approve") {
      if (subroom.status !== "pending") {
        return NextResponse.json({ error: "Este pedido já foi analisado." }, { status: 409 });
      }
      await query(
        "UPDATE room_subrooms SET status = 'active', reviewed_by = $1, reviewed_at = now(), updated_at = now() WHERE id = $2",
        [user.id, subroom.id]
      );
      await createNotification({
        userId: subroom.created_by,
        actorId: user.id,
        type: "room_subroom_approved",
        title: "Sub-sala aprovada",
        body: `“${subroom.name}” foi aprovada em “${room.name}”.`,
        entityType: "room",
        entityId: id,
        data: { roomId: id, subroomId: subroom.id },
      });
      await emitRoomEvent(id, "room:subrooms", { roomId: id, subroomId: subroom.id, status: "active" });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "reject") {
      if (subroom.status !== "pending") {
        return NextResponse.json({ error: "Este pedido já foi analisado." }, { status: 409 });
      }
      const reason = cleanText(data.reason ?? "", 300) || null;
      await query(
        `UPDATE room_subrooms
            SET status = 'rejected', reviewed_by = $1, reviewed_at = now(),
                rejection_reason = $2, updated_at = now()
          WHERE id = $3`,
        [user.id, reason, subroom.id]
      );
      await createNotification({
        userId: subroom.created_by,
        actorId: user.id,
        type: "room_subroom_rejected",
        title: "Pedido de sub-sala recusado",
        body: `“${subroom.name}” não foi aprovada em “${room.name}”.${reason ? ` Motivo: ${reason}` : ""}`,
        entityType: "room",
        entityId: id,
        data: { roomId: id, subroomId: subroom.id },
      });
      await emitRoomEvent(id, "room:subrooms", { roomId: id, subroomId: subroom.id, status: "rejected" });
      return NextResponse.json({ ok: true });
    }

    // delete
    await query("DELETE FROM room_subrooms WHERE id = $1 AND room_id = $2", [subroom.id, id]);
    if (isStaff(user.global_role)) {
      await logRoomOversight(user.id, id, "room:subroom_delete", {
        subroomId: subroom.id,
        name: subroom.name,
        status: subroom.status,
      });
    }
    await emitRoomEvent(id, "room:subrooms", { roomId: id, subroomId: subroom.id, status: "deleted" });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
