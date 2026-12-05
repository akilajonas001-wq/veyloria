import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, isStaff, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { assertCanComment, areBlocked } from "@/lib/permissions";
import { createNotification } from "@/lib/notifications";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";
import { checkActionRate } from "@/lib/rate-limit";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), profileUserId: z.string().uuid(), content: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("update"), commentId: z.string().uuid(), content: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("delete"), commentId: z.string().uuid() }),
  z.object({ action: z.literal("like"), commentId: z.string().uuid() }),
  z.object({ action: z.literal("unlike"), commentId: z.string().uuid() }),
]);

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const profileUserId = searchParams.get("profileUserId");
    const before = searchParams.get("before");
    if (!profileUserId) return NextResponse.json({ error: "Perfil não informado." }, { status: 400 });
    if (await areBlocked(user.id, profileUserId)) return NextResponse.json({ comments: [], hasMore: false });

    const params: unknown[] = [user.id, profileUserId];
    let beforeClause = "";
    if (before && !Number.isNaN(new Date(before).getTime())) {
      params.push(before);
      beforeClause = "AND c.created_at < $3::timestamptz";
    }

    const latest = await query<{
      id: string; author_id: string; content: string; created_at: string; updated_at: string;
      username: string; rpg_name: string | null; avatar_url: string | null;
      frame_css_class: string | null; frame_image_url: string | null;
      like_count: string; liked: boolean;
    }>(
      `SELECT c.id, c.author_id, c.content, c.created_at, c.updated_at,
              u.username, p.rpg_name, p.avatar_url, f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              (SELECT count(*) FROM comment_likes cl WHERE cl.comment_id = c.id)::text AS like_count,
              EXISTS (SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = $1) AS liked
         FROM comments c
         JOIN users u ON u.id = c.author_id
         JOIN profiles p ON p.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE c.profile_user_id = $2 AND c.deleted_at IS NULL ${beforeClause}
        ORDER BY c.created_at DESC
        LIMIT 21`,
      params
    );
    const hasMore = latest.length > 20;
    const page = latest.slice(0, 20).reverse();
    const titles = await getEquippedTitlesForUsers(Array.from(new Set(page.map((c) => c.author_id))));
    return NextResponse.json({
      comments: page.map((c) => ({ ...c, like_count: Number(c.like_count), titles: titles.get(c.author_id) ?? [] })),
      hasMore,
      nextBefore: page[0]?.created_at ?? null,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "create") {
      checkActionRate(`comment:${user.id}`, 12, 5 * 60_000);
      await assertCanComment(user, data.profileUserId);
      const content = cleanText(data.content, 2000);
      if (!content) return NextResponse.json({ error: "Escreva um comentário." }, { status: 422 });
      const comment = await one<{ id: string; created_at: string }>(
        "INSERT INTO comments (profile_user_id,author_id,content) VALUES ($1,$2,$3) RETURNING id, created_at",
        [data.profileUserId, user.id, content]
      );
      await createNotification({
        userId: data.profileUserId,
        actorId: user.id,
        type: "comment",
        title: "Novo comentário no seu perfil",
        body: `#${user.username}: ${content.slice(0, 120)}`,
        entityType: "comment",
        entityId: comment?.id ?? null,
        data: { commentId: comment?.id, authorId: user.id },
        force: true,
      });
      return NextResponse.json({ ok: true, comment }, { status: 201 });
    }

    const comment = await one<{
      id: string; profile_user_id: string; author_id: string; content: string; deleted_at: string | null;
    }>(
      "SELECT id,profile_user_id,author_id,content,deleted_at FROM comments WHERE id = $1",
      [data.commentId]
    );
    if (!comment || comment.deleted_at) return NextResponse.json({ error: "Comentário não encontrado." }, { status: 404 });

    if (data.action === "update") {
      if (comment.author_id !== user.id) return NextResponse.json({ error: "Você só pode editar seu comentário." }, { status: 403 });
      const content = cleanText(data.content, 2000);
      if (!content) return NextResponse.json({ error: "O comentário não pode ficar vazio." }, { status: 422 });
      await query("UPDATE comments SET content = $1, updated_at = now() WHERE id = $2", [content, data.commentId]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "delete") {
      const canDelete = comment.author_id === user.id || comment.profile_user_id === user.id || isStaff(user.global_role);
      if (!canDelete) return NextResponse.json({ error: "Você não pode excluir este comentário." }, { status: 403 });
      await query("UPDATE comments SET deleted_at = now(), deleted_by = $1 WHERE id = $2", [user.id, data.commentId]);
      return NextResponse.json({ ok: true });
    }

    if (data.action === "like") {
      if (await areBlocked(user.id, comment.author_id)) return NextResponse.json({ error: "Não é possível curtir este comentário." }, { status: 403 });
      await query("INSERT INTO comment_likes (comment_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [data.commentId, user.id]);
      if (comment.author_id !== user.id) {
        await createNotification({
          userId: comment.author_id,
          actorId: user.id,
          type: "comment_like",
          title: "Curtida no seu comentário",
          body: `#${user.username} curtiu seu comentário.`,
          entityType: "comment",
          entityId: comment.id,
          force: true,
        });
      }
      const count = await one<{ count: string }>("SELECT count(*)::text AS count FROM comment_likes WHERE comment_id = $1", [data.commentId]);
      return NextResponse.json({ ok: true, liked: true, likeCount: Number(count?.count ?? 0) });
    }

    if (data.action === "unlike") {
      await query("DELETE FROM comment_likes WHERE comment_id = $1 AND user_id = $2", [data.commentId, user.id]);
      const count = await one<{ count: string }>("SELECT count(*)::text AS count FROM comment_likes WHERE comment_id = $1", [data.commentId]);
      return NextResponse.json({ ok: true, liked: false, likeCount: Number(count?.count ?? 0) });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
