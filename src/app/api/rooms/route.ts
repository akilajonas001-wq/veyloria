import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, cleanText } from "@/lib/api";
import { transaction } from "@/lib/db";
import { generateInviteCode, generateRoomPublicId } from "@/lib/utils";
import { emitRoomEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { screenContent } from "@/lib/moderation";

const schema = z.object({
  name: z.string().trim().min(3, "O nome da sala deve ter pelo menos 3 caracteres.").max(60, "Nome longo demais."),
  description: z.string().max(1200, "A descrição deve ter no máximo 1200 caracteres.").optional().default(""),
  coverUrl: z.string().max(500).nullable().optional(),
  isPrivate: z.boolean().optional().default(false),
  joinPolicy: z.enum(["open", "request"]).optional().default("open"),
  maxMembers: z.coerce.number().int().min(2).max(500).optional().default(100),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    let result: { id: string; public_id: string; invite_code: string } | null = null;
    for (let attempt = 0; attempt < 6 && !result; attempt += 1) {
      const publicId = generateRoomPublicId();
      const inviteCode = generateInviteCode();
      try {
        result = await transaction(async (client) => {
          const inserted = await client.query<{ id: string; public_id: string; invite_code: string }>(
            `INSERT INTO rooms (public_id, invite_code, name, description, cover_url, is_private, join_policy, owner_id, max_members)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
             RETURNING id, public_id, invite_code`,
            [
              publicId,
              inviteCode,
              cleanText(data.name, 60),
              cleanText(data.description, 1200),
              data.coverUrl || null,
              data.isPrivate,
              data.isPrivate ? "invite_only" : data.joinPolicy,
              user.id,
              data.maxMembers,
            ]
          );
          const room = inserted.rows[0];
          await client.query("INSERT INTO room_members (room_id,user_id,role) VALUES ($1,$2,'owner')", [room.id, user.id]);
          await client.query(
            "INSERT INTO room_messages (room_id,author_id,content,kind) VALUES ($1,$2,$3,'system')",
            [room.id, user.id, "A sala foi criada. Que a história comece."]
          );
          await client.query("INSERT INTO recent_rooms (user_id,room_id) VALUES ($1,$2) ON CONFLICT (user_id,room_id) DO UPDATE SET last_visited_at = now()", [user.id, room.id]);
          return room;
        });
      } catch (error) {
        if ((error as { code?: string }).code !== "23505") throw error;
      }
    }

    if (!result) {
      return NextResponse.json({ error: "Não foi possível gerar a identificação da sala. Tente novamente." }, { status: 503 });
    }

    await emitRoomEvent(result.id, "room:created", { roomId: result.id, by: user.id });
    await screenContent({
      targetType: "room",
      targetId: result.id,
      name: data.name,
      description: data.description,
    }).catch((error) => console.error("Falha na triagem automática de sala.", error));
    await createNotification({
      userId: user.id,
      actorId: user.id,
      type: "system",
      title: "Sala criada",
      body: `“${data.name}” está pronta para receber histórias.`,
      entityType: "room",
      entityId: result.id,
      force: true,
    });

    return NextResponse.json({ id: result.id, publicId: result.public_id, inviteCode: result.invite_code }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
