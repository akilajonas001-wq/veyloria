"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Loader2,
  MessageCircle,
  Search,
  ShieldBan,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { postJson } from "@/lib/client";
import { cn, getPresenceLabel, timeAgo } from "@/lib/utils";

export type FriendEntry = {
  id: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
  friendship_id?: string;
  since: string;
};

export type FriendRequest = {
  id: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
  friendship_id: string;
  created_at: string;
};

type Tab = "friends" | "requests" | "blocked";

export function FriendsView({
  friends,
  incoming,
  outgoing,
  blocked,
}: {
  friends: FriendEntry[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  blocked: FriendEntry[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("friends");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<FriendRequest | FriendEntry | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<FriendEntry | null>(null);

  const requestsCount = incoming.length + outgoing.length;

  const filteredFriends = useMemo(() => {
    const term = search.trim().toLowerCase();
    return friends.filter((friend) => !term || friend.username.toLowerCase().includes(term) || friend.rpg_name?.toLowerCase().includes(term));
  }, [friends, search]);

  async function act(key: string, fn: () => Promise<unknown>, success: string) {
    setBusy(key);
    try {
      await fn();
      toast.success(success);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
    } finally {
      setBusy(null);
    }
  }

  async function openConversation(userId: string) {
    setBusy(`message:${userId}`);
    try {
      const data = await postJson<{ conversationId: string }>("/api/conversations", { mode: "dm", userId });
      router.push(`/messages/${data.conversationId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível abrir a conversa.");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-9">
      <div className="mb-6">
        <p className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.05] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-200/70">
          <Users size={10} /> Círculo de aliados
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">Aliados</h1>
        <p className="mt-1 text-sm text-mist/55">Amizades, solicitações e pessoas bloqueadas. Sua rede de confiança em Veyloria.</p>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
          {[
            { key: "friends" as const, label: `Aliados (${friends.length})` },
            { key: "requests" as const, label: `Solicitações${requestsCount ? ` (${requestsCount})` : ""}` },
            { key: "blocked" as const, label: `Bloqueados (${blocked.length})` },
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[11px] font-medium transition",
                tab === item.key ? "bg-violet-500/15 text-violet-100" : "text-mist/45 hover:text-silver"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        {tab === "friends" && (
          <div className="relative sm:w-64">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist/35" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="field !pl-9" placeholder="Buscar aliados..." aria-label="Buscar aliados" />
          </div>
        )}
      </div>

      {tab === "friends" && (
        friends.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Seu círculo está vazio"
            description="Encontre viajantes na exploração ou abra um perfil e envie uma solicitação de amizade."
            action={<Link href="/explore" className="btn-primary text-xs">Explorar salas</Link>}
          />
        ) : filteredFriends.length === 0 ? (
          <EmptyState icon={Search} title="Nenhum aliado encontrado" description="Tente buscar por outro nome ou personagem." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredFriends.map((friend) => (
              <article key={friend.friendship_id} className="soft-panel flex items-start gap-3 p-4">
                <Link href={`/profile/${friend.username}`} className="shrink-0">
                  <Avatar
                    reserve="right"
                    username={friend.username}
                    src={friend.avatar_url}
                    frameClass={friend.frame_css_class}
                    frameImage={friend.frame_image_url}
                    position={friend.avatar_framing}
                    presence={friend.presence}
                    size="md"
                  />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${friend.username}`} className="block truncate text-sm font-semibold text-silver hover:text-violet-200">
                    #{friend.username}
                  </Link>
                  <p className="truncate text-[11px] text-mist/45">{friend.rpg_name || getPresenceLabel(friend.presence)}</p>
                  <p className="mt-1 text-[9px] text-mist/25">Aliados desde {timeAgo(friend.since)}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button
                      onClick={() => openConversation(friend.id)}
                      disabled={busy === `message:${friend.id}`}
                      className="inline-flex items-center gap-1 rounded-full border border-violet-300/20 bg-violet-500/[0.08] px-2.5 py-1 text-[10px] text-violet-200 transition hover:bg-violet-500/15 disabled:opacity-50"
                    >
                      {busy === `message:${friend.id}` ? <Loader2 size={10} className="animate-spin" /> : <MessageCircle size={10} />} Mensagem
                    </button>
                    <button
                      onClick={() => setConfirmRemove(friend)}
                      className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] text-mist/55 transition hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <UserMinus size={10} /> Remover
                    </button>
                    <button
                      onClick={() => setConfirmBlock(friend)}
                      className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] text-mist/55 transition hover:bg-rose-500/10 hover:text-rose-300"
                      aria-label={`Bloquear ${friend.username}`}
                    >
                      <ShieldBan size={10} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {tab === "requests" && (
        <div className="space-y-6">
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
              <UserPlus size={12} className="text-violet-300/60" /> Recebidas ({incoming.length})
            </h2>
            {incoming.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-[11px] text-mist/35">Nenhuma solicitação recebida.</p>
            ) : (
              <div className="space-y-2">
                {incoming.map((request) => (
                  <article key={request.friendship_id} className="soft-panel flex items-center gap-3 p-3.5">
                    <Link href={`/profile/${request.username}`} className="shrink-0">
                      <Avatar
                        reserve="right"
                        username={request.username}
                        src={request.avatar_url}
                        frameClass={request.frame_css_class}
                        frameImage={request.frame_image_url}
                        position={request.avatar_framing}
                        presence={request.presence}
                        size="sm"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/profile/${request.username}`} className="block truncate text-xs font-semibold text-silver hover:text-violet-200">#{request.username}</Link>
                      <p className="truncate text-[10px] text-mist/40">{request.rpg_name || "Deseja caminhar ao seu lado"} · {timeAgo(request.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        onClick={() => act(`accept:${request.friendship_id}`, () => postJson("/api/friends", { action: "respond", friendshipId: request.friendship_id, accept: true }), "Agora vocês são aliados.")}
                        disabled={busy === `accept:${request.friendship_id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        {busy === `accept:${request.friendship_id}` ? <Loader2 size={10} className="animate-spin" /> : <Check size={11} />} Aceitar
                      </button>
                      <button
                        onClick={() => act(`decline:${request.friendship_id}`, () => postJson("/api/friends", { action: "respond", friendshipId: request.friendship_id, accept: false }), "Solicitação recusada.")}
                        disabled={busy === `decline:${request.friendship_id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1.5 text-[10px] text-mist transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                      >
                        <X size={11} /> Recusar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
              <UserCheck size={12} className="text-ice/60" /> Enviadas ({outgoing.length})
            </h2>
            {outgoing.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-[11px] text-mist/35">Nenhuma solicitação pendente enviada.</p>
            ) : (
              <div className="space-y-2">
                {outgoing.map((request) => (
                  <article key={request.friendship_id} className="soft-panel flex items-center gap-3 p-3.5">
                    <Link href={`/profile/${request.username}`} className="shrink-0">
                      <Avatar reserve="right" username={request.username} src={request.avatar_url} frameClass={request.frame_css_class} frameImage={request.frame_image_url} position={request.avatar_framing} presence={request.presence} size="sm" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/profile/${request.username}`} className="block truncate text-xs font-semibold text-silver hover:text-violet-200">#{request.username}</Link>
                      <p className="text-[10px] text-mist/40">Aguardando resposta · {timeAgo(request.created_at)}</p>
                    </div>
                    <button
                      onClick={() => act(`cancel:${request.friendship_id}`, () => postJson("/api/friends", { action: "remove", targetId: request.id }), "Solicitação cancelada.")}
                      disabled={busy === `cancel:${request.friendship_id}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1.5 text-[10px] text-mist transition hover:text-silver disabled:opacity-50"
                    >
                      {busy === `cancel:${request.friendship_id}` ? <Loader2 size={10} className="animate-spin" /> : <X size={10} />} Cancelar
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "blocked" && (
        blocked.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="Ninguém bloqueado" description="Pessoas bloqueadas não podem interagir com você. Você pode desbloquear a qualquer momento." />
        ) : (
          <div className="space-y-2">
            {blocked.map((entry) => (
              <article key={entry.id} className="soft-panel flex items-center gap-3 p-3.5">
                <Avatar reserve="right" username={entry.username} src={entry.avatar_url} frameClass={entry.frame_css_class} frameImage={entry.frame_image_url} position={entry.avatar_framing} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-silver/80">#{entry.username}</p>
                  <p className="text-[10px] text-mist/35">Bloqueado {timeAgo(entry.since)}</p>
                </div>
                <button
                  onClick={() => act(`unblock:${entry.id}`, () => postJson("/api/friends", { action: "unblock", targetId: entry.id }), "Usuário desbloqueado.")}
                  disabled={busy === `unblock:${entry.id}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 px-2.5 py-1.5 text-[10px] text-mist transition hover:text-silver disabled:opacity-50"
                >
                  {busy === `unblock:${entry.id}` ? <Loader2 size={10} className="animate-spin" /> : <ShieldCheck size={10} />} Desbloquear
                </button>
              </article>
            ))}
          </div>
        )
      )}

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (!confirmRemove) return;
          act(`remove:${confirmRemove.id}`, () => postJson("/api/friends", { action: "remove", targetId: confirmRemove.id }), "Amizade removida.").then(() => setConfirmRemove(null));
        }}
        title="Remover amizade"
        description={confirmRemove ? `Você e #${confirmRemove.username} deixarão de ser aliados.` : ""}
        confirmLabel="Remover"
        danger
        loading={Boolean(confirmRemove && busy === `remove:${confirmRemove.id}`)}
      />

      <ConfirmDialog
        open={Boolean(confirmBlock)}
        onClose={() => setConfirmBlock(null)}
        onConfirm={() => {
          if (!confirmBlock) return;
          act(`block:${confirmBlock.id}`, () => postJson("/api/friends", { action: "block", targetId: confirmBlock.id }), "Usuário bloqueado.").then(() => setConfirmBlock(null));
        }}
        title="Bloquear usuário"
        description={confirmBlock ? `#${confirmBlock.username} não poderá enviar mensagens, solicitações ou interagir com você.` : ""}
        confirmLabel="Bloquear"
        danger
        loading={Boolean(confirmBlock && busy === `block:${confirmBlock.id}`)}
      />
    </div>
  );
}
