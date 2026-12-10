"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Crown,
  Flag,
  ImagePlus,
  Loader2,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Save,
  Send,
  Settings2,
  Shield,
  ShieldOff,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { StyledTitle } from "@/components/styled-title";
import { Modal } from "@/components/ui/modal";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ReportDialog } from "@/components/report-dialog";
import { UserPicker, type PickUser } from "@/components/messages/user-picker";
import {
  apiFetch,
  deleteJson,
  patchJson,
  postJson,
  uploadImage,
} from "@/lib/client";
import { cn, formatTime, getPresenceLabel } from "@/lib/utils";
import type { StyledTitle as TitleType } from "@/types";

export type ChatConversation = {
  id: string;
  name: string | null;
  image_url: string | null;
  is_group: boolean;
  created_by: string | null;
  created_at: string;
};

export type ChatMembership = {
  role: "owner" | "admin" | "member";
  muted_until: string | null;
  last_read_at: string;
};

export type ChatMember = {
  id: string;
  username: string;
  role: "owner" | "admin" | "member";
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
  joined_at: string;
};

export type ChatMessage = {
  id: string;
  seq: string;
  sender_id: string;
  content: string;
  image_url: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  username: string;
  avatar_url: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  titles?: TitleType[];
};

type ConfirmState =
  | { kind: "leave" }
  | { kind: "delete" }
  | { kind: "remove"; member: ChatMember }
  | { kind: "transfer"; member: ChatMember }
  | null;

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const map = new Map<string, ChatMessage>();
  for (const message of current) map.set(message.id, message);
  for (const message of incoming) map.set(message.id, message);
  return Array.from(map.values()).sort((a, b) => Number(a.seq) - Number(b.seq));
}

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: date.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function roleLabel(role: string) {
  if (role === "owner") return "Líder";
  if (role === "admin") return "Administração";
  return "Membro";
}

export function ConversationView({
  conversation,
  membership,
  members: initialMembers,
  initialMessages,
  initialHasMore,
  currentUserId,
}: {
  conversation: ChatConversation;
  membership: ChatMembership;
  members: ChatMember[];
  initialMessages: ChatMessage[];
  initialHasMore: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [members, setMembers] = useState(initialMembers);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addSelected, setAddSelected] = useState<PickUser[]>([]);
  const [adding, setAdding] = useState(false);
  const [groupName, setGroupName] = useState(conversation.name ?? "");
  const [groupImage, setGroupImage] = useState(conversation.image_url);
  const [savingGroup, setSavingGroup] = useState(false);
  const [muted, setMuted] = useState(
    Boolean(membership.muted_until && new Date(membership.muted_until).getTime() > Date.now())
  );
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [nearBottom, setNearBottom] = useState(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const didRefresh = useRef(false);

  const canManage = membership.role === "owner" || membership.role === "admin";
  const isOwner = membership.role === "owner";
  const other = !conversation.is_group ? members.find((member) => member.id !== currentUserId) ?? null : null;
  const title = conversation.is_group ? conversation.name || "Grupo sem nome" : other?.username ? `#${other.username}` : "Conversa";
  const onlineMembers = members.filter((member) => member.presence === "online").length;

  const loadLatest = useCallback(async () => {
    try {
      const data = await apiFetch<{ messages: ChatMessage[] }>(`/api/conversations/${conversation.id}/messages?limit=40`);
      setMessages((current) => mergeMessages(current, data.messages));
    } catch {
      // A próxima atualização ou reconexão resolve.
    }
  }, [conversation.id]);

  const loadDetails = useCallback(async () => {
    try {
      const data = await apiFetch<{ members: ChatMember[]; membership: ChatMembership }>(
        `/api/conversations/${conversation.id}`
      );
      setMembers(data.members);
      setMuted(Boolean(data.membership.muted_until && new Date(data.membership.muted_until).getTime() > Date.now()));
    } catch {}
  }, [conversation.id]);

  const markRead = useCallback(() => {
    postJson(`/api/conversations/${conversation.id}/read`, {}).catch(() => {});
  }, [conversation.id]);

  const scrollToBottom = useCallback((smooth = false) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollToBottom());
    return () => cancelAnimationFrame(frame);
  }, [scrollToBottom]);

  useEffect(() => {
    markRead();
    if (!didRefresh.current) {
      didRefresh.current = true;
      const timer = setTimeout(() => router.refresh(), 1400);
      return () => clearTimeout(timer);
    }
  }, [markRead, router]);

  useEffect(() => {
    function onEvent(event: Event) {
      const detail = (event as CustomEvent).detail as
        | { type?: string; conversation_id?: string | null }
        | undefined;
      if (!detail?.type || detail.conversation_id !== conversation.id) return;

      if (detail.type === "conversation:deleted") {
        toast.error("Esta conversa foi encerrada.");
        router.push("/messages");
        return;
      }
      if (
        detail.type === "conversation:message" ||
        detail.type === "conversation:message_updated" ||
        detail.type === "conversation:message_deleted"
      ) {
        loadLatest();
      }
      if (detail.type === "conversation:members_changed") {
        loadDetails();
      }
      if (detail.type === "conversation:updated") {
        router.refresh();
      }
    }
    window.addEventListener("veyloria:event", onEvent);
    return () => window.removeEventListener("veyloria:event", onEvent);
  }, [conversation.id, loadDetails, loadLatest, router]);

  useEffect(() => {
    if (nearBottom && document.visibilityState === "visible") {
      markRead();
      scrollToBottom();
    }
  }, [messages.length, markRead, nearBottom, scrollToBottom]);

  async function loadOlder() {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    const previousHeight = scrollRef.current?.scrollHeight ?? 0;
    try {
      const data = await apiFetch<{ messages: ChatMessage[]; hasMore: boolean }>(
        `/api/conversations/${conversation.id}/messages?before=${messages[0].seq}&limit=40`
      );
      setMessages((current) => mergeMessages(data.messages, current));
      setHasMore(data.hasMore);
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight - previousHeight;
        }
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível carregar o histórico.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function upload(file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    setUploading(true);
    try {
      const { url } = await uploadImage(file, "messages");
      setImage(url);
      composerRef.current?.focus();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
    }
  }

  async function send() {
    if (sending || uploading) return;
    const content = text.trim();
    const imageUrl = image;
    if (!content && !imageUrl) return;

    const self = members.find((member) => member.id === currentUserId);
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nextSeq = messages.reduce((max, item) => Math.max(max, Number(item.seq) || 0), 0) + 1;
    const optimistic: ChatMessage = {
      id: tempId,
      seq: String(nextSeq),
      sender_id: currentUserId,
      content,
      image_url: imageUrl,
      edited_at: null,
      deleted_at: null,
      created_at: new Date().toISOString(),
      username: self?.username ?? "você",
      avatar_url: self?.avatar_url ?? null,
      frame_css_class: self?.frame_css_class ?? null,
      frame_image_url: self?.frame_image_url ?? null,
    };

    // Envio otimista: aparece na hora à direita e é confirmado pelo servidor.
    setMessages((current) => [...current, optimistic]);
    setText("");
    setImage(null);
    setSending(true);
    markRead();
    if (composerRef.current) composerRef.current.style.height = "";
    requestAnimationFrame(() => scrollToBottom(true));

    try {
      const data = await postJson<{ message: { id: string; seq: string; created_at: string } }>(
        `/api/conversations/${conversation.id}/messages`,
        { content, imageUrl }
      );
      setMessages((current) => {
        const existing = current.find((item) => item.id === tempId);
        const next = current.filter((item) => item.id !== tempId && item.id !== data.message.id);
        if (existing) next.push({ ...existing, ...data.message });
        return next.sort((a, b) => Number(a.seq) - Number(b.seq));
      });
      composerRef.current?.focus();
    } catch (error) {
      setMessages((current) => current.filter((item) => item.id !== tempId));
      setText((current) => (current.trim() ? current : content));
      setImage((current) => current ?? imageUrl);
      composerRef.current?.focus();
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a mensagem.");
    } finally {
      setSending(false);
    }
  }

  async function saveEdit(message: ChatMessage) {
    const content = editText.trim();
    if (!content) {
      toast.error("A mensagem não pode ficar vazia.");
      return;
    }
    setSavingEdit(true);
    try {
      await patchJson(`/api/conversations/${conversation.id}/messages/${message.id}`, { content });
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id ? { ...item, content, edited_at: new Date().toISOString() } : item
        )
      );
      setEditingId(null);
      toast.success("Mensagem atualizada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível editar a mensagem.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function removeMessage() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteJson(`/api/conversations/${conversation.id}/messages/${deleteTarget.id}`);
      setMessages((current) =>
        current.map((item) =>
          item.id === deleteTarget.id
            ? { ...item, content: "", image_url: null, deleted_at: new Date().toISOString() }
            : item
        )
      );
      setDeleteTarget(null);
      toast.success("Mensagem removida.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover a mensagem.");
    } finally {
      setDeleting(false);
    }
  }

  async function toggleMute() {
    setActionBusy("mute");
    try {
      if (muted) {
        await patchJson(`/api/conversations/${conversation.id}`, { action: "unmute" });
        setMuted(false);
        toast.success("Notificações da conversa reativadas.");
      } else {
        await patchJson(`/api/conversations/${conversation.id}`, { action: "mute", hours: 8 });
        setMuted(true);
        toast.success("Conversa silenciada por 8 horas.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar as notificações.");
    } finally {
      setActionBusy(null);
    }
  }

  async function memberAction(action: "promote" | "demote" | "removeMember" | "transfer", member: ChatMember) {
    setActionBusy(`${action}:${member.id}`);
    try {
      await patchJson(`/api/conversations/${conversation.id}`, { action, userId: member.id });
      await loadDetails();
      toast.success(
        action === "promote"
          ? `#${member.username} agora é administração.`
          : action === "demote"
            ? `#${member.username} não é mais administração.`
            : action === "transfer"
              ? `#${member.username} agora lidera o grupo.`
              : `#${member.username} foi removido(a).`
      );
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
    } finally {
      setActionBusy(null);
      setConfirm(null);
    }
  }

  async function confirmAction() {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      if (confirm.kind === "remove") {
        await memberAction("removeMember", confirm.member);
      } else if (confirm.kind === "transfer") {
        await memberAction("transfer", confirm.member);
      } else if (confirm.kind === "leave") {
        await patchJson(`/api/conversations/${conversation.id}`, { action: "leave" });
        toast.success("Você saiu da conversa.");
        router.push("/messages");
        router.refresh();
      } else if (confirm.kind === "delete") {
        await apiFetch(`/api/conversations/${conversation.id}`, { method: "DELETE" });
        toast.success("Grupo excluído.");
        router.push("/messages");
        router.refresh();
      }
      setConfirm(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
    } finally {
      setConfirmBusy(false);
    }
  }

  async function saveGroup() {
    if (groupName.trim().length < 2) {
      toast.error("O nome do grupo precisa ter pelo menos 2 caracteres.");
      return;
    }
    setSavingGroup(true);
    try {
      await patchJson(`/api/conversations/${conversation.id}`, {
        action: "update",
        name: groupName.trim(),
        imageUrl: groupImage,
      });
      toast.success("Grupo atualizado.");
      setSettingsOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o grupo.");
    } finally {
      setSavingGroup(false);
    }
  }

  async function uploadGroupImage(file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    setSavingGroup(true);
    try {
      const { url } = await uploadImage(file, "groups");
      setGroupImage(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setSavingGroup(false);
    }
  }

  async function addMembers() {
    if (!addSelected.length) return;
    setAdding(true);
    try {
      await patchJson(`/api/conversations/${conversation.id}`, {
        action: "addMembers",
        userIds: addSelected.map((user) => user.id),
      });
      toast.success("Participantes adicionados.");
      setAddSelected([]);
      setAddOpen(false);
      await loadDetails();
      await loadLatest();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível adicionar os participantes.");
    } finally {
      setAdding(false);
    }
  }

  function toggleAdd(user: PickUser) {
    if (addSelected.some((item) => item.id === user.id)) {
      setAddSelected(addSelected.filter((item) => item.id !== user.id));
      return;
    }
    if (members.length + addSelected.length >= 5) {
      toast.error("O grupo pode ter no máximo 5 pessoas, incluindo você.");
      return;
    }
    setAddSelected([...addSelected, user]);
  }

  const renderedMessages = useMemo(() => {
    return messages.map((message, index) => {
      const previous = messages[index - 1];
      const isNewDay = !previous || !sameDay(previous.created_at, message.created_at);
      const grouped =
        !isNewDay &&
        previous &&
        previous.sender_id === message.sender_id &&
        new Date(message.created_at).getTime() - new Date(previous.created_at).getTime() < 5 * 60_000;
      return { message, isNewDay, grouped };
    });
  }, [messages]);

  const memberPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
            {conversation.is_group ? "Participantes" : "Sobre a conversa"}
          </h3>
          <p className="mt-0.5 text-[10px] text-mist/30">{onlineMembers} online de {members.length}</p>
        </div>
        {conversation.is_group && canManage && (
          <IconButton label="Adicionar participante" onClick={() => setAddOpen(true)}>
            <UserPlus size={14} />
          </IconButton>
        )}
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {members.map((member) => (
          <div
            key={member.id}
            className="group flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-white/[0.035]"
          >
            <Link href={`/profile/${member.username}`} className="shrink-0">
              <Avatar
                reserve="right"
                username={member.username}
                src={member.avatar_url}
                frameClass={member.frame_css_class}
                frameImage={member.frame_image_url}
                position={member.avatar_framing}
                presence={member.presence}
                size="sm"
              />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/profile/${member.username}`} className="block truncate text-[11px] font-semibold text-silver/90 hover:text-violet-200">
                #{member.username}
              </Link>
              <span className="block text-[9px] text-mist/35">
                {member.role === "owner" ? "Líder do grupo" : member.role === "admin" ? "Administração" : getPresenceLabel(member.presence)}
              </span>
            </div>
            {member.id === currentUserId ? (
              <span className="chip !px-1.5 !py-0.5 !text-[7px] text-violet-200/60">Você</span>
            ) : (
              <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                {conversation.is_group && isOwner && member.role !== "owner" && (
                  <>
                    {member.role === "member" ? (
                      <button
                        onClick={() => memberAction("promote", member)}
                        disabled={actionBusy === `promote:${member.id}`}
                        title="Promover a administrador"
                        className="grid h-6 w-6 place-items-center rounded-md text-mist/45 hover:bg-white/[0.06] hover:text-violet-200"
                      >
                        <Shield size={11} />
                      </button>
                    ) : (
                      <button
                        onClick={() => memberAction("demote", member)}
                        disabled={actionBusy === `demote:${member.id}`}
                        title="Remover administração"
                        className="grid h-6 w-6 place-items-center rounded-md text-mist/45 hover:bg-white/[0.06] hover:text-amber-200"
                      >
                        <ShieldOff size={11} />
                      </button>
                    )}
                    <button
                      onClick={() => setConfirm({ kind: "transfer", member })}
                      title="Transferir liderança"
                      className="grid h-6 w-6 place-items-center rounded-md text-mist/45 hover:bg-white/[0.06] hover:text-gold"
                    >
                      <Crown size={11} />
                    </button>
                  </>
                )}
                {conversation.is_group && canManage && member.role !== "owner" && !(membership.role === "admin" && member.role === "admin") && (
                  <button
                    onClick={() => setConfirm({ kind: "remove", member })}
                    title="Remover do grupo"
                    className="grid h-6 w-6 place-items-center rounded-md text-mist/45 hover:bg-rose-500/10 hover:text-rose-300"
                  >
                    <UserMinus size={11} />
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-white/[0.06] p-3">
        {conversation.is_group && canManage && (
          <Button variant="secondary" className="w-full !justify-start !text-[11px]" onClick={() => setSettingsOpen(true)}>
            <Settings2 size={13} /> Configurações do grupo
          </Button>
        )}
        <Button variant="ghost" className="w-full !justify-start !text-[11px]" onClick={toggleMute} disabled={actionBusy === "mute"}>
          {muted ? <Bell size={13} /> : <BellOff size={13} />} {muted ? "Reativar notificações" : "Silenciar por 8h"}
        </Button>
        {conversation.is_group ? (
          <>
            <Button variant="ghost" className="w-full !justify-start !text-[11px] !text-rose-300/70" onClick={() => setConfirm({ kind: "leave" })}>
              <LogOut size={13} /> Sair do grupo
            </Button>
            {isOwner && (
              <Button variant="ghost" className="w-full !justify-start !text-[11px] !text-rose-300/70" onClick={() => setConfirm({ kind: "delete" })}>
                <Trash2 size={13} /> Excluir grupo
              </Button>
            )}
          </>
        ) : (
          <Button
            variant="ghost"
            className="w-full !justify-start !text-[11px]"
            onClick={async () => {
              try {
                await patchJson(`/api/conversations/${conversation.id}`, { action: "hide" });
                toast.success("Conversa arquivada.");
                router.push("/messages");
                router.refresh();
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Não foi possível arquivar.");
              }
            }}
          >
            <X size={13} /> Arquivar conversa
          </Button>
        )}
        {!conversation.is_group && other && (
          <p className="px-1 pt-1 text-[9px] leading-relaxed text-mist/25">
            Conversa privada com #{other.username}. Membros não podem ser adicionados a mensagens diretas.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-62px)] overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col pb-[57px] md:pb-0">
        <header className="flex items-center gap-3 border-b border-white/[0.07] bg-[#080b16]/60 px-3 py-2.5 backdrop-blur sm:px-5">
          <Link href="/messages" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-mist transition hover:bg-white/[0.06] hover:text-silver" aria-label="Voltar para conversas">
            <ArrowLeft size={17} />
          </Link>
          {conversation.is_group ? (
            <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-white/15 bg-gradient-to-br from-[#2a2150] to-[#0d1120] text-violet-200/80">
              {conversation.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={conversation.image_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <Users size={16} />
              )}
            </span>
          ) : other ? (
            <Link href={`/profile/${other.username}`} className="shrink-0">
              <Avatar
                reserve="right"
                username={other.username}
                src={other.avatar_url}
                frameClass={other.frame_css_class}
                frameImage={other.frame_image_url}
                position={other.avatar_framing}
                presence={other.presence}
                size="sm"
              />
            </Link>
          ) : (
            <span className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.05] text-mist/50"><MessageCircle size={16} /></span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-sm font-semibold tracking-wide text-silver sm:text-base">
              {conversation.is_group ? title : other ? <Link href={`/profile/${other.username}`} className="hover:text-violet-200">{title}</Link> : title}
            </h1>
            <p className="truncate text-[10px] text-mist/40">
              {conversation.is_group
                ? `${members.length} participante${members.length === 1 ? "" : "s"} · ${onlineMembers} online`
                : other
                  ? getPresenceLabel(other.presence)
                  : "Conversa privada"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <IconButton label={muted ? "Reativar notificações" : "Silenciar conversa"} onClick={toggleMute} disabled={actionBusy === "mute"}>
              {muted ? <BellOff size={15} /> : <Bell size={15} />}
            </IconButton>
            <button
              onClick={() => setPanelOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-3 py-1.5 text-[10px] text-mist transition hover:text-silver lg:hidden"
            >
              <Users size={13} /> {members.length}
            </button>
            <IconButton label="Participantes" className="hidden lg:inline-grid" onClick={() => setPanelOpen(true)}>
              <Users size={15} />
            </IconButton>
          </div>
        </header>

        <div
          ref={scrollRef}
          onScroll={(event) => {
            const element = event.currentTarget;
            setNearBottom(element.scrollHeight - element.scrollTop - element.clientHeight < 150);
          }}
          className="chat-scroll chat-bg flex-1 overflow-y-auto px-3 py-4 sm:px-6"
        >
          <div className="mx-auto max-w-3xl space-y-1">
            {hasMore && (
              <div className="flex justify-center pb-3">
                <button
                  onClick={loadOlder}
                  disabled={loadingOlder}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-[#070a14]/70 px-3 py-1.5 text-[10px] text-mist/55 transition hover:text-silver disabled:opacity-50"
                >
                  {loadingOlder ? <Loader2 size={11} className="animate-spin" /> : null}
                  {loadingOlder ? "Carregando..." : "Carregar mensagens anteriores"}
                </button>
              </div>
            )}

            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl border border-violet-300/15 bg-violet-500/[0.07] text-violet-300/70">
                  <MessageCircle size={22} />
                </span>
                <h2 className="mt-4 font-display text-lg text-silver">O primeiro sussurro</h2>
                <p className="mt-1 max-w-sm text-sm text-mist/45">
                  {conversation.is_group
                    ? "Nenhuma mensagem neste grupo ainda. Diga algo para começar a crônica."
                    : other
                      ? `Envie uma mensagem para #${other.username} e comece esta história.`
                      : "Envie a primeira mensagem desta conversa."}
                </p>
              </div>
            )}

            {renderedMessages.map(({ message, isNewDay, grouped }) => {
              const own = message.sender_id === currentUserId;
              const deleted = Boolean(message.deleted_at);
              const pending = message.id.startsWith("temp-");
              const canDelete = !deleted && !pending && (own || canManage);
              const member = members.find((item) => item.id === message.sender_id);
              return (
                <div key={message.id}>
                  {isNewDay && (
                    <div className="flex items-center gap-3 py-5">
                      <span className="h-px flex-1 bg-white/[0.10]" />
                      <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-mist/85">{dayLabel(message.created_at)}</span>
                      <span className="h-px flex-1 bg-white/[0.10]" />
                    </div>
                  )}
                  <div className={cn("group/message flex gap-2.5", own ? "flex-row-reverse" : "flex-row")}>
                    <div className="w-9 shrink-0">
                      {(grouped === false || !grouped) && (
                        <Avatar
                          reserve="right"
                          username={message.username}
                          src={message.avatar_url}
                          frameClass={message.frame_css_class}
                          frameImage={message.frame_image_url}
                          size="sm"
                        />
                      )}
                    </div>
                    <div className={cn("min-w-0 max-w-[86%] sm:max-w-[74%]", own ? "items-end text-right" : "items-start")}>
                      {!grouped && (
                        <div className={cn("mb-1 flex flex-wrap items-baseline gap-2", own ? "justify-end" : "justify-start")}>
                          <Link href={`/profile/${message.username}`} className="text-[14px] font-bold text-white hover:text-violet-200">
                            #{message.username}
                          </Link>
                          {conversation.is_group && member && (
                            <span className={cn(
                              "text-[11px] uppercase tracking-wider",
                              member.role === "owner" ? "text-gold" : member.role === "admin" ? "text-violet-100" : "text-mist/80"
                            )}>
                              {roleLabel(member.role)}
                            </span>
                          )}
                          <span className="text-[11px] text-mist/80">{formatTime(message.created_at)}</span>
                        </div>
                      )}
                      {message.titles && message.titles.length > 0 && !deleted && (
                        <div className={cn("mb-1 flex flex-wrap gap-x-2 gap-y-0.5", own ? "justify-end" : "justify-start")}>
                          {message.titles.map((title) => (
                            <StyledTitle key={title.user_title_id ?? title.id} title={title} className="!text-[10px]" />
                          ))}
                        </div>
                      )}

                      <div className={cn("relative inline-flex max-w-full flex-col gap-1.5 text-left", own ? "items-end" : "items-start")}>
                        {deleted ? (
                          <div className="rounded-2xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2 text-[13px] italic text-mist/80">
                            Mensagem removida
                          </div>
                        ) : editingId === message.id ? (
                          <div className="w-full min-w-[240px] rounded-2xl border border-violet-300/20 bg-[#0b0f1d] p-2">
                            <textarea
                              value={editText}
                              onChange={(event) => setEditText(event.target.value)}
                              className="field min-h-20 resize-y !text-[13px]"
                              maxLength={10000}
                              autoFocus
                            />
                            <div className="mt-2 flex justify-end gap-1.5">
                              <button
                                onClick={() => setEditingId(null)}
                                className="rounded-lg px-2.5 py-1 text-[10px] text-mist/50 hover:text-silver"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={() => saveEdit(message)}
                                disabled={savingEdit}
                                className="inline-flex items-center gap-1 rounded-lg bg-violet-500 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
                              >
                                {savingEdit ? <Loader2 size={10} className="animate-spin" /> : <Save size={10} />} Salvar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={cn(
                              "rounded-2xl border px-4 py-2.5 text-[16px] leading-relaxed shadow-[0_2px_12px_-6px_rgba(0,0,0,.8)]",
                              own
                                ? "border-violet-300/45 bg-[#3a2a63] font-semibold text-white"
                                : "border-white/[0.20] bg-[#27314f] font-semibold text-white",
                              grouped === true ? (own ? "rounded-tr-md" : "rounded-tl-md") : "",
                              pending && "opacity-85"
                            )}
                          >
                            {message.content && (
                              <p className="message-body whitespace-pre-wrap break-words">{message.content}</p>
                            )}
                            {message.image_url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={message.image_url}
                                alt="Imagem enviada na conversa"
                                className="mt-1 max-h-72 w-full max-w-xs rounded-xl border border-white/10 object-cover"
                                loading="lazy"
                              />
                            )}
                          </div>
                        )}

                        {pending && <span className="mt-0.5 text-[10px] text-mist/60">Enviando...</span>}

                        {!deleted && !pending && editingId !== message.id && (
                          <div className={cn(
                            "flex items-center gap-1 text-[11px] text-mist/70 opacity-0 transition group-hover/message:opacity-100",
                            own ? "justify-end" : "justify-start"
                          )}>
                            {message.edited_at && <span className="mr-0.5">editada</span>}
                            {own && (
                              <button
                                onClick={() => { setEditingId(message.id); setEditText(message.content); }}
                                title="Editar mensagem"
                                className="grid h-5 w-5 place-items-center rounded hover:bg-white/[0.06] hover:text-silver"
                              >
                                <Pencil size={9} />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => setDeleteTarget(message)}
                                title="Excluir mensagem"
                                className="grid h-5 w-5 place-items-center rounded hover:bg-rose-500/10 hover:text-rose-300"
                              >
                                <Trash2 size={9} />
                              </button>
                            )}
                            {!own && (
                              <button
                                onClick={() => setReportTarget(message)}
                                title="Denunciar mensagem"
                                className="grid h-5 w-5 place-items-center rounded hover:bg-amber-500/10 hover:text-amber-200"
                              >
                                <Flag size={9} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        </div>

        {muted && (
          <div className="flex items-center gap-2 border-t border-amber-300/10 bg-amber-500/[0.05] px-4 py-2 text-[10px] text-amber-200/70">
            <BellOff size={11} /> Você silenciou esta conversa. Ainda pode enviar mensagens.
          </div>
        )}

        <div className="border-t border-white/[0.07] bg-[#080b16]/80 px-3 py-2.5 backdrop-blur sm:px-5">
          <div className="mx-auto max-w-3xl">
            {image && (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Prévia da imagem" className="h-14 w-14 rounded-lg object-cover" />
                <span className="flex-1 text-[11px] text-mist/70">Imagem pronta para envio</span>
                <button onClick={() => setImage(null)} className="grid h-7 w-7 place-items-center rounded-full text-mist/45 hover:bg-white/[0.06] hover:text-silver" aria-label="Remover imagem">
                  <X size={13} />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={imageInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => upload(event.target.files?.[0])}
              />
              <IconButton label="Anexar imagem" onClick={() => imageInput.current?.click()} disabled={uploading || sending}>
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />}
              </IconButton>
              <textarea
                ref={composerRef}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  const el = event.currentTarget;
                  el.style.height = "auto";
                  el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send();
                  }
                }}
                rows={1}
                maxLength={10000}
                placeholder={conversation.is_group ? "Escreva para o grupo..." : other ? `Escreva para #${other.username}...` : "Escreva uma mensagem..."}
                className="field max-h-32 min-h-[46px] flex-1 resize-none !py-2.5 !text-[15px] !font-semibold"
                aria-label="Escreva uma mensagem"
              />
              <button
                onClick={send}
                disabled={sending || uploading || (!text.trim() && !image)}
                className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-[0_10px_30px_-10px_rgba(139,92,246,.8)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Enviar mensagem"
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </div>
            <p className="mt-1 hidden text-right text-[11px] text-mist/65 sm:block">Enter envia · Shift + Enter quebra a linha</p>
          </div>
        </div>
      </div>

      <aside className="hidden w-72 shrink-0 border-l border-white/[0.07] bg-[#070a14]/50 lg:block">
        {memberPanel}
      </aside>

      <Modal open={panelOpen} onClose={() => setPanelOpen(false)} title="Participantes" size="sm">
        <div className="max-h-[65vh]">{memberPanel}</div>
      </Modal>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Configurações do grupo"
        description="Identidade e imagem do grupo. Apenas liderança e administração podem alterar."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSettingsOpen(false)} disabled={savingGroup}>Cancelar</Button>
            <Button onClick={saveGroup} disabled={savingGroup || groupName.trim().length < 2}>
              {savingGroup ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Salvar
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <span className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#2a2150] to-[#0d1120] text-violet-200/70">
              {groupImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={groupImage} alt="" className="h-full w-full object-cover" />
              ) : (
                <Users size={22} />
              )}
            </span>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] text-silver transition hover:bg-white/[0.08]">
                <ImagePlus size={12} /> Enviar imagem
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => uploadGroupImage(event.target.files?.[0])} />
              </label>
              {groupImage && (
                <button onClick={() => setGroupImage(null)} className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] text-mist/50 hover:text-rose-300">
                  Remover
                </button>
              )}
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="edit-group-name">Nome do grupo</label>
            <input id="edit-group-name" value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={80} className="field" />
          </div>
        </div>
      </Modal>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Adicionar participantes"
        description={`Busque viajantes e selecione quem entra no grupo. Limite de 5 pessoas, incluindo você (${members.length}/5).`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAddOpen(false)} disabled={adding}>Cancelar</Button>
            <Button onClick={addMembers} disabled={adding || !addSelected.length}>
              {adding ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Adicionar
            </Button>
          </div>
        }
      >
        <UserPicker selected={addSelected} onToggle={toggleAdd} excludeIds={members.map((member) => member.id)} autoFocus />
        {members.length >= 5 ? (
          <p className="mt-2 text-[10px] text-amber-200/60">O grupo já atingiu o limite de 5 pessoas.</p>
        ) : (
          <p className="mt-2 text-[10px] text-mist/35">Você pode adicionar mais {5 - members.length} pessoa(s).</p>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={confirmAction}
        title={
          confirm?.kind === "leave"
            ? "Sair da conversa"
            : confirm?.kind === "delete"
              ? "Excluir grupo"
              : confirm?.kind === "transfer"
                ? "Transferir liderança"
                : "Remover participante"
        }
        description={
          confirm?.kind === "leave"
            ? conversation.is_group
              ? "Você deixará de ver esta conversa. Se for o líder, transfira a liderança antes de sair."
              : "A conversa será arquivada para você. O histórico permanece com o outro participante."
            : confirm?.kind === "delete"
              ? "O grupo será encerrado para todos os participantes. Esta ação não pode ser desfeita."
              : confirm?.kind === "transfer"
                ? `#${confirm.member.username} se tornará líder do grupo e você passará a administração.`
                : confirm?.kind === "remove"
                  ? `#${confirm.member.username} perderá acesso ao grupo.`
                  : ""
        }
        confirmLabel={confirm?.kind === "transfer" ? "Transferir" : "Confirmar"}
        danger={confirm?.kind !== "transfer"}
        loading={confirmBusy}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={removeMessage}
        title="Excluir mensagem"
        description="A mensagem será removida para todos os participantes e não poderá ser recuperada."
        confirmLabel="Excluir"
        danger
        loading={deleting}
      />

      {reportTarget && (
        <ReportDialog
          open={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
          targetType="private_message"
          targetId={reportTarget.id}
          targetLabel={`mensagem de #${reportTarget.username}`}
        />
      )}
    </div>
  );
}
