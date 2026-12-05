import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { getMembership } from "@/lib/permissions";
import { createNotification } from "@/lib/notifications";
import { checkActionRate } from "@/lib/rate-limit";

const schema = z.object({
  targetType: z.enum(["user", "room", "room_message", "comment", "private_message"]),
  targetId: z.string().uuid(),
  reason: z.string().trim().min(3, "Escolha um motivo.").max(100),
  description: z.string().trim().min(10, "Descreva o problema com pelo menos 10 caracteres.").max(2000),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);
    checkActionRate(`report:${user.id}`, 8, 60 * 60_000);

    let reportedUserId: string | null = null;
    let context: Record<string, unknown> = {};

    if (data.targetType === "user") {
      const target = await one<{ id: string }>("SELECT id FROM users WHERE id = $1 AND status = 'active'", [data.targetId]);
      if (!target) return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
      if (target.id === user.id) return NextResponse.json({ error: "Você não pode denunciar a si mesmo." }, { status: 400 });
      reportedUserId = target.id;
    } else if (data.targetType === "room") {
      const room = await one<{ id: string; owner_id: string; name: string }>("SELECT id,owner_id,name FROM rooms WHERE id = $1 AND deleted_at IS NULL", [data.targetId]);
      if (!room) return NextResponse.json({ error: "Sala não encontrada." }, { status: 404 });
      reportedUserId = room.owner_id;
      context = { roomName: room.name };
    } else if (data.targetType === "room_message") {
      const message = await one<{ author_id: string; room_id: string; content: string }>(
        "SELECT author_id,room_id,content FROM room_messages WHERE id = $1 AND deleted_at IS NULL",
        [data.targetId]
      );
      if (!message) return NextResponse.json({ error: "Mensagem não encontrada." }, { status: 404 });
      if (!(await getMembership(message.room_id, user.id))) {
        return NextResponse.json({ error: "Você não tem acesso a esta mensagem." }, { status: 403 });
      }
      reportedUserId = message.author_id;
      context = { roomId: message.room_id, excerpt: message.content.slice(0, 300) };
    } else if (data.targetType === "comment") {
      const comment = await one<{ author_id: string; profile_user_id: string; content: string }>(
        "SELECT author_id,profile_user_id,content FROM comments WHERE id = $1 AND deleted_at IS NULL",
        [data.targetId]
      );
      if (!comment) return NextResponse.json({ error: "Comentário não encontrado." }, { status: 404 });
      reportedUserId = comment.author_id;
      context = { profileUserId: comment.profile_user_id, excerpt: comment.content.slice(0, 300) };
    } else {
      const message = await one<{ sender_id: string; conversation_id: string; content: string }>(
        "SELECT sender_id,conversation_id,content FROM private_messages WHERE id = $1 AND deleted_at IS NULL",
        [data.targetId]
      );
      if (!message) return NextResponse.json({ error: "Mensagem não encontrada." }, { status: 404 });
      const member = await one("SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL", [message.conversation_id, user.id]);
      if (!member) return NextResponse.json({ error: "Você não tem acesso a esta mensagem." }, { status: 403 });
      reportedUserId = message.sender_id;
      context = { conversationId: message.conversation_id, excerpt: message.content.slice(0, 300) };
    }

    if (reportedUserId === user.id) return NextResponse.json({ error: "Você não pode denunciar a si mesmo." }, { status: 400 });

    const report = await one<{ id: string }>(
      `INSERT INTO reports (reporter_id,target_type,target_id,reported_user_id,reason,description)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [user.id, data.targetType, data.targetId, reportedUserId, cleanText(data.reason, 100), cleanText(data.description, 2000)]
    );

    const staff = await query<{ id: string }>("SELECT id FROM users WHERE global_role IN ('platform_owner','admin','moderator') AND status = 'active'");
    await Promise.all(staff.map((member) => createNotification({
      userId: member.id,
      actorId: user.id,
      type: "report_update",
      title: "Nova denúncia recebida",
      body: `Uma denúncia de ${data.targetType.replace("_", " ")} foi registrada por #${user.username}.`,
      entityType: "report",
      entityId: report?.id ?? null,
      data: { reportId: report?.id, targetType: data.targetType, targetId: data.targetId, ...context },
      force: true,
    })));

    return NextResponse.json({ ok: true, reportId: report?.id }, { status: 201 });
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError?.code === "23505") {
      return NextResponse.json({ error: "Você já denunciou este conteúdo. Aguarde a análise." }, { status: 409 });
    }
    return jsonError(error);
  }
}
