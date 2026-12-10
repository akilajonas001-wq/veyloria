"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Loader2, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { StyledTitle } from "@/components/styled-title";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { apiFetch, patchJson, postJson } from "@/lib/client";
import { cn, timeAgo } from "@/lib/utils";
import type { StyledTitle as Title } from "@/types";

export type CommentItem = {
  id: string;
  author_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  like_count: number;
  liked: boolean;
  titles: Title[];
};

export function CommentSection({
  profileUserId,
  profileUsername,
  initialComments,
  initialHasMore,
  canComment,
  currentUserId,
  isStaffUser,
  totalLikes,
}: {
  profileUserId: string;
  profileUsername: string;
  initialComments: CommentItem[];
  initialHasMore: boolean;
  canComment: boolean;
  currentUserId: string;
  isStaffUser: boolean;
  totalLikes: number;
}) {
  const router = useRouter();
  const [comments, setComments] = useState(initialComments);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [content, setContent] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [editing, setEditing] = useState<CommentItem | null>(null);
  const [editContent, setEditContent] = useState("");
  const [deleting, setDeleting] = useState<CommentItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function refreshComments() {
    const data = await apiFetch<{ comments: CommentItem[]; hasMore: boolean }>(`/api/comments?profileUserId=${profileUserId}`);
    setComments(data.comments);
    setHasMore(data.hasMore);
    router.refresh();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!content.trim()) return;
    setSending(true);
    try {
      await postJson("/api/comments", { action: "create", profileUserId, content });
      setContent("");
      await refreshComments();
      toast.success("Comentário publicado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível comentar.");
    } finally {
      setSending(false);
    }
  }

  async function loadMore() {
    if (!comments.length) return;
    setLoadingMore(true);
    try {
      const data = await apiFetch<{ comments: CommentItem[]; hasMore: boolean }>(
        `/api/comments?profileUserId=${profileUserId}&before=${encodeURIComponent(comments[0].created_at)}`
      );
      setComments((current) => [...data.comments, ...current]);
      setHasMore(data.hasMore);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível carregar.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggleLike(comment: CommentItem) {
    setBusy(comment.id);
    try {
      const action = comment.liked ? "unlike" : "like";
      const data = await postJson<{ liked: boolean; likeCount: number }>("/api/comments", { action, commentId: comment.id });
      setComments((current) => current.map((item) => item.id === comment.id ? { ...item, liked: data.liked, like_count: data.likeCount } : item));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível curtir.");
    } finally {
      setBusy(null);
    }
  }

  async function saveEdit() {
    if (!editing || !editContent.trim()) return;
    setBusy(editing.id);
    try {
      await patchJson("/api/comments", { action: "update", commentId: editing.id, content: editContent });
      await refreshComments();
      setEditing(null);
      toast.success("Comentário atualizado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível editar.");
    } finally {
      setBusy(null);
    }
  }

  async function removeComment() {
    if (!deleting) return;
    setBusy(deleting.id);
    try {
      await postJson("/api/comments", { action: "delete", commentId: deleting.id });
      setComments((current) => current.filter((item) => item.id !== deleting.id));
      setDeleting(null);
      router.refresh();
      toast.success("Comentário excluído.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="comments" className="soft-panel p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="section-title flex items-center gap-2"><MessageSquare size={16} className="text-violet-300/70" /> Comentários</h2>
        <span className="text-[10px] text-mist/35">{comments.length}{hasMore ? "+" : ""} · {totalLikes} curtida{totalLikes === 1 ? "" : "s"} no perfil</span>
      </div>

      {canComment ? (
        <form onSubmit={submit} className="mb-6">
          <div className="relative">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="field min-h-20 resize-y pr-24"
              placeholder={`Deixe uma mensagem para #${profileUsername}...`}
              maxLength={2000}
              required
            />
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
              <span className="text-[9px] text-mist/25">{content.length}/2000</span>
              <Button type="submit" disabled={sending || !content.trim()} className="!px-3 !py-1.5 !text-xs">
                {sending ? <Loader2 size={12} className="animate-spin" /> : null}
                Publicar
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <p className="mb-6 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[11px] text-mist/40">
          Este perfil não aceita novos comentários no momento.
        </p>
      )}

      {comments.length === 0 ? (
        <div className="py-10 text-center">
          <Heart size={20} className="mx-auto text-mist/20" />
          <p className="mt-2 text-sm text-mist/40">Nenhum comentário ainda. Seja a primeira voz desta história.</p>
        </div>
      ) : (
        <div className="space-y-1">
          {hasMore && (
            <div className="mb-3 flex justify-center">
              <button onClick={loadMore} disabled={loadingMore} className="text-[10px] text-violet-300/60 transition hover:text-violet-200">
                {loadingMore ? "Carregando..." : "Carregar comentários anteriores"}
              </button>
            </div>
          )}
          {comments.map((comment) => {
            const canEdit = comment.author_id === currentUserId;
            const canDelete = comment.author_id === currentUserId || profileUserId === currentUserId || isStaffUser;
            return (
              <article key={comment.id} className="group rounded-xl px-2 py-3 transition hover:bg-white/[0.02] sm:px-3">
                <div className="flex gap-3">
                  <a href={`/profile/${comment.username}`} className="shrink-0">
                    <Avatar
                      reserve="right"
                      username={comment.username}
                      src={comment.avatar_url}
                      frameClass={comment.frame_css_class}
                      frameImage={comment.frame_image_url}
                      size="sm"
                    />
                  </a>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <a href={`/profile/${comment.username}`} className="text-xs font-semibold text-silver hover:text-violet-200">#{comment.username}</a>
                      {comment.rpg_name && <span className="text-[10px] text-mist/45">{comment.rpg_name}</span>}
                      <span className="text-[9px] text-mist/25">· {timeAgo(comment.created_at)}{comment.updated_at !== comment.created_at ? " · editado" : ""}</span>
                      {(canEdit || canDelete) && (
                        <div className="ml-auto flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                          {canEdit && (
                            <button onClick={() => { setEditing(comment); setEditContent(comment.content); }} className="rounded p-1 text-mist/35 hover:text-silver" aria-label="Editar comentário"><Pencil size={11} /></button>
                          )}
                          {canDelete && (
                            <button onClick={() => setDeleting(comment)} className="rounded p-1 text-mist/35 hover:text-rose-300" aria-label="Excluir comentário"><Trash2 size={11} /></button>
                          )}
                        </div>
                      )}
                    </div>
                    {comment.titles.length > 0 && (
                      <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                        {comment.titles.slice(0, 2).map((title) => <StyledTitle key={title.user_title_id ?? title.id} title={title} className="!text-[11px]" />)}
                      </div>
                    )}
                    <p className="message-body mt-1 text-[13px] leading-5 text-mist/75">{comment.content}</p>
                    <button
                      onClick={() => toggleLike(comment)}
                      disabled={busy === comment.id}
                      className={cn("mt-1.5 flex items-center gap-1 text-[10px] transition", comment.liked ? "text-rose-300/80" : "text-mist/30 hover:text-mist/60")}
                    >
                      <Heart size={11} fill={comment.liked ? "currentColor" : "none"} /> {comment.like_count > 0 ? comment.like_count : "Curtir"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={removeComment}
        title="Excluir comentário"
        description="O comentário será removido do perfil. Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        danger
        loading={busy === deleting?.id}
      />

      {editing && (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-[#03040a]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0b0f1d] p-5 shadow-2xl">
            <h3 className="font-display text-lg text-silver">Editar comentário</h3>
            <textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} className="field mt-4 min-h-28 resize-y" maxLength={2000} />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button onClick={saveEdit} disabled={busy === editing.id || !editContent.trim()}>
                {busy === editing.id && <Loader2 size={14} className="animate-spin" />} Salvar
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
