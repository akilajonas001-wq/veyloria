"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BellOff,
  ChevronRight,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Plus,
  Search,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { UserPicker, type PickUser } from "@/components/messages/user-picker";
import { postJson } from "@/lib/client";
import { cn, timeAgo } from "@/lib/utils";

export type ConversationItem = {
  id: string;
  name: string | null;
  image_url: string | null;
  is_group: boolean;
  updated_at: string;
  role: "owner" | "admin" | "member";
  muted_until: string | null;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  other_username: string | null;
  other_avatar: string | null;
  other_id: string | null;
  other_presence: string | null;
  other_framing: { x: number; y: number; zoom: number } | null;
  other_frame_css_class: string | null;
  other_frame_image_url: string | null;
};

type Filter = "all" | "dm" | "groups";

export function MessagesIndex({ conversations }: { conversations: ConversationItem[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<"dm" | "group">("dm");
  const [selected, setSelected] = useState<PickUser[]>([]);
  const [groupName, setGroupName] = useState("");
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return conversations.filter((conversation) => {
      if (filter === "dm" && conversation.is_group) return false;
      if (filter === "groups" && !conversation.is_group) return false;
      if (!term) return true;
      const label = conversation.is_group
        ? conversation.name ?? ""
        : conversation.other_username ?? "";
      return label.toLowerCase().includes(term);
    });
  }, [conversations, filter, search]);

  const unreadTotal = conversations.reduce((total, conversation) => total + conversation.unread_count, 0);

  function openComposer(nextMode: "dm" | "group") {
    setMode(nextMode);
    setSelected([]);
    setGroupName("");
    setModalOpen(true);
  }

  function toggleUser(user: PickUser) {
    if (selected.some((item) => item.id === user.id)) {
      setSelected(selected.filter((item) => item.id !== user.id));
      return;
    }
    if (mode === "dm") {
      setSelected([user]);
      return;
    }
    if (selected.length >= 4) {
      toast.error("Um grupo pode ter no máximo 5 pessoas, incluindo você.");
      return;
    }
    setSelected([...selected, user]);
  }

  async function create() {
    if (!selected.length) {
      toast.error(mode === "dm" ? "Escolha um viajante para conversar." : "Escolha ao menos um participante.");
      return;
    }
    if (mode === "group" && groupName.trim().length < 2) {
      toast.error("Dê um nome ao grupo com pelo menos 2 caracteres.");
      return;
    }
    setCreating(true);
    try {
      const data =
        mode === "dm"
          ? await postJson<{ conversationId: string }>("/api/conversations", { mode: "dm", userId: selected[0].id })
          : await postJson<{ conversationId: string }>("/api/conversations", {
              mode: "group",
              name: groupName.trim(),
              userIds: selected.map((user) => user.id),
            });
      toast.success(mode === "dm" ? "Conversa iniciada." : "Grupo criado.");
      setModalOpen(false);
      router.push(`/messages/${data.conversationId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível iniciar a conversa.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:py-9">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.05] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-200/70">
            <Sparkles size={10} /> Sussurros privados
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">Conversas</h1>
          <p className="mt-1 text-sm text-mist/55">
            Mensagens diretas e grupos entre viajantes. {unreadTotal > 0 ? `${unreadTotal} não lida${unreadTotal === 1 ? "" : "s"}.` : "Tudo em dia."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => openComposer("dm")}>
            <UserRound size={15} /> Nova conversa
          </Button>
          <Button onClick={() => openComposer("group")}>
            <Plus size={15} /> Novo grupo
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
          {[
            { key: "all" as const, label: "Todas", icon: MessagesSquare },
            { key: "dm" as const, label: "Diretas", icon: UserRound },
            { key: "groups" as const, label: "Grupos", icon: Users },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium transition",
                filter === key ? "bg-violet-500/15 text-violet-100" : "text-mist/45 hover:text-silver"
              )}
            >
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist/35" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="field !pl-9"
            placeholder="Buscar conversas..."
            aria-label="Buscar conversas"
          />
        </div>
      </div>

      {conversations.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="Nenhuma conversa ainda"
          description="Encontre um aliado no perfil ou na exploração e envie a primeira mensagem. Grupos também podem ser criados aqui."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={() => openComposer("dm")}><UserRound size={15} /> Nova conversa</Button>
              <Button onClick={() => openComposer("group")}><Plus size={15} /> Novo grupo</Button>
            </div>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="Nada encontrado" description="Ajuste a busca ou o filtro para encontrar outra conversa." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.015]">
          {filtered.map((conversation) => {
            const muted = Boolean(conversation.muted_until && new Date(conversation.muted_until).getTime() > Date.now());
            const title = conversation.is_group ? conversation.name || "Grupo sem nome" : conversation.other_username ? `#${conversation.other_username}` : "Viajante";
            const timestamp = conversation.last_message_at ?? conversation.updated_at;
            return (
              <Link
                key={conversation.id}
                href={`/messages/${conversation.id}`}
                className="group flex items-center gap-3 border-b border-white/[0.05] px-4 py-3.5 transition last:border-0 hover:bg-white/[0.03]"
              >
                {conversation.is_group ? (
                  <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border border-white/15 bg-gradient-to-br from-[#2a2150] to-[#0d1120] text-violet-200/80">
                    {conversation.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={conversation.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Users size={18} />
                    )}
                  </span>
                ) : (
                  <Avatar
                    reserve="right"
                    username={conversation.other_username ?? "Viajante"}
                    src={conversation.other_avatar}
                    frameClass={conversation.other_frame_css_class}
                    frameImage={conversation.other_frame_image_url}
                    position={conversation.other_framing}
                    presence={conversation.other_presence}
                    size="md"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn("truncate text-sm font-semibold", conversation.unread_count ? "text-silver" : "text-silver/80")}>{title}</span>
                    {conversation.is_group && <span className="chip !px-2 !py-0.5 !text-[8px]">{conversation.role === "owner" ? "Líder" : conversation.role === "admin" ? "Admin" : "Grupo"}</span>}
                    {muted && <BellOff size={11} className="shrink-0 text-mist/30" />}
                  </span>
                  <span className={cn("mt-0.5 block truncate text-[11px]", conversation.unread_count ? "text-mist/70" : "text-mist/40")}>
                    {conversation.last_message?.trim() || "Nenhuma mensagem ainda."}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-[9px] text-mist/30">{timeAgo(timestamp)}</span>
                  {conversation.unread_count > 0 ? (
                    <span className="grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-gradient-to-br from-violet-400 to-indigo-600 px-1 text-[9px] font-bold text-white">
                      {conversation.unread_count > 99 ? "99+" : conversation.unread_count}
                    </span>
                  ) : (
                    <ChevronRight size={13} className="text-mist/20 transition group-hover:translate-x-0.5 group-hover:text-mist/45" />
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={mode === "dm" ? "Nova conversa" : "Novo grupo"}
        description={mode === "dm" ? "Escolha um viajante para iniciar uma conversa privada." : "Reúna até 5 pessoas, incluindo você. Você será o líder e poderá gerenciar participantes."}
      >
        <div className="space-y-4">
          <div className="flex gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
            <button
              onClick={() => { setMode("dm"); setSelected((current) => current.slice(0, 1)); }}
              className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-medium transition", mode === "dm" ? "bg-violet-500/15 text-violet-100" : "text-mist/45 hover:text-silver")}
            >
              <UserRound size={13} /> Conversa direta
            </button>
            <button
              onClick={() => setMode("group")}
              className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-medium transition", mode === "group" ? "bg-violet-500/15 text-violet-100" : "text-mist/45 hover:text-silver")}
            >
              <Users size={13} /> Grupo
            </button>
          </div>

          {mode === "group" && (
            <div>
              <label className="field-label" htmlFor="group-name">Nome do grupo</label>
              <input
                id="group-name"
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                maxLength={80}
                className="field"
                placeholder="Ex.: Círculo da Lua Partida"
              />
            </div>
          )}

          <div>
            <span className="field-label">{mode === "dm" ? "Viajante" : "Participantes (máx. 5)"}</span>
            <UserPicker selected={selected} onToggle={toggleUser} autoFocus />
            {mode === "group" && (
              <p className="mt-1.5 text-[10px] text-mist/35">Você + {selected.length} de 4 convidados. Grupos têm no máximo 5 pessoas.</p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={creating}>Cancelar</Button>
            <Button onClick={create} disabled={creating || !selected.length || (mode === "group" && groupName.trim().length < 2)}>
              {creating ? <Loader2 size={14} className="animate-spin" /> : mode === "dm" ? <MessageCircle size={14} /> : <Plus size={14} />}
              {creating ? "Criando..." : mode === "dm" ? "Iniciar conversa" : "Criar grupo"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
