"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  CheckCheck,
  Heart,
  Loader2,
  MailOpen,
  MessageCircle,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { InvitationCard } from "@/components/rooms/invitation-card";
import { postJson } from "@/lib/client";
import { cn, timeAgo } from "@/lib/utils";

export type NotificationItem = {
  id: string;
  actor_id: string | null;
  type: string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  actor_username: string | null;
  actor_avatar: string | null;
};

const FRIEND_TYPES = ["friend_request", "friend_accept"];
const ROOM_TYPES = [
  "room_invite",
  "room_invite_accepted",
  "room_invite_declined",
  "room_join_request",
  "room_approved",
  "room_join_rejected",
  "room_update",
  "room_deleted",
  "room_join",
  "room_subroom_request",
  "room_subroom_approved",
  "room_subroom_rejected",
];
const SOCIAL_TYPES = ["profile_like", "comment", "comment_like"];
const MODERATION_TYPES = ["moderation", "report_update"];
const SYSTEM_TYPES = ["system", "title_grant", "frame_grant"];

type Filter = "all" | "unread" | "friends" | "rooms" | "social" | "moderation" | "system";

function matchesFilter(notification: NotificationItem, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "unread") return !notification.read_at;
  if (filter === "friends") return FRIEND_TYPES.includes(notification.type);
  if (filter === "rooms") return ROOM_TYPES.includes(notification.type);
  if (filter === "social") return SOCIAL_TYPES.includes(notification.type);
  if (filter === "moderation") return MODERATION_TYPES.includes(notification.type);
  return SYSTEM_TYPES.includes(notification.type);
}

function iconFor(type: string) {
  if (FRIEND_TYPES.includes(type)) return UserPlus;
  if (type === "dm_message") return MessageCircle;
  if (type === "profile_like" || type === "comment_like") return Heart;
  if (type === "comment") return MessageCircle;
  if (MODERATION_TYPES.includes(type)) return Shield;
  if (type === "room_invite") return MailOpen;
  if (ROOM_TYPES.includes(type)) return Users;
  if (type === "title_grant" || type === "frame_grant") return Sparkles;
  if (type === "system") return BellRing;
  return Bell;
}

export function NotificationsView({ notifications: initial, isStaff }: { notifications: NotificationItem[]; isStaff: boolean }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);

  const unread = notifications.filter((notification) => !notification.read_at).length;

  const filtered = useMemo(
    () => notifications.filter((notification) => matchesFilter(notification, filter)),
    [notifications, filter]
  );

  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: "Todas" },
    { key: "unread", label: `Não lidas${unread ? ` (${unread})` : ""}` },
    { key: "friends", label: "Amizades" },
    { key: "rooms", label: "Salas" },
    { key: "social", label: "Social" },
    { key: "moderation", label: "Moderação" },
    { key: "system", label: "Sistema" },
  ];

  function hrefFor(notification: NotificationItem) {
    const data = notification.data || {};
    if (FRIEND_TYPES.includes(notification.type)) return "/friends";
    if (notification.type === "dm_message") {
      return typeof data.conversationId === "string" ? `/messages/${data.conversationId}` : "/messages";
    }
    if (SOCIAL_TYPES.includes(notification.type) && notification.actor_username) {
      return `/profile/${notification.actor_username}`;
    }
    if (ROOM_TYPES.includes(notification.type)) {
      if (typeof data.roomId === "string") {
        const subroom = typeof data.subroomId === "string" ? `?subroom=${data.subroomId}` : "";
        return `/rooms/${data.roomId}${subroom}`;
      }
      if (notification.entity_id && notification.entity_type !== "room_invitation") return `/rooms/${notification.entity_id}`;
    }
    if ((notification.type === "title_grant" || notification.type === "frame_grant") && notification.actor_username) {
      return `/profile/${notification.actor_username}`;
    }
    if (MODERATION_TYPES.includes(notification.type) && isStaff) return "/admin";
    return null;
  }

  async function markRead(notification: NotificationItem) {
    if (notification.read_at) return;
    setNotifications((current) =>
      current.map((item) => (item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item))
    );
    try {
      await postJson("/api/notifications", { action: "markRead", id: notification.id });
      router.refresh();
    } catch {}
  }

  async function markAll() {
    if (!unread) return;
    setBusy("all");
    try {
      await postJson("/api/notifications", { action: "markAll" });
      setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
      toast.success("Todas as notificações foram marcadas como lidas.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível marcar como lidas.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(notification: NotificationItem) {
    setBusy(`delete:${notification.id}`);
    try {
      await postJson("/api/notifications", { action: "delete", id: notification.id });
      setNotifications((current) => current.filter((item) => item.id !== notification.id));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover.");
    } finally {
      setBusy(null);
    }
  }

  async function clearAll() {
    setBusy("clear");
    try {
      await postJson("/api/notifications", { action: "clear" });
      setNotifications([]);
      setClearOpen(false);
      toast.success("Notificações limpas.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível limpar.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:py-9">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.05] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-200/70">
            <Bell size={10} /> Sinais do universo
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">Notificações</h1>
          <p className="mt-1 text-sm text-mist/55">{unread ? `${unread} não lida${unread === 1 ? "" : "s"}.` : "Nenhum sinal pendente."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={markAll} disabled={!unread || busy === "all"}>
            {busy === "all" ? <Loader2 size={14} className="animate-spin" /> : <CheckCheck size={14} />} Marcar todas
          </Button>
          <Button variant="ghost" onClick={() => setClearOpen(true)} disabled={!notifications.length}>
            <Trash2 size={14} /> Limpar
          </Button>
        </div>
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={cn(
              "shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-medium transition",
              filter === tab.key ? "bg-violet-500/15 text-violet-100" : "text-mist/45 hover:text-silver"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={filter === "unread" ? CheckCheck : Bell}
          title={filter === "unread" ? "Tudo em dia" : "Nenhum sinal por aqui"}
          description={filter === "unread" ? "Você leu todas as notificações. Novos sinais aparecerão aqui." : "Quando alguém interagir com você, avisaremos neste espaço."}
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((notification) => {
            const Icon = iconFor(notification.type);
            const href = hrefFor(notification);
            const data = notification.data || {};
            const isInvite = notification.type === "room_invite" && typeof data.invitationId === "string";

            return (
              <article
                key={notification.id}
                className={cn(
                  "relative overflow-hidden rounded-2xl border transition",
                  notification.read_at
                    ? "border-white/[0.055] bg-white/[0.012]"
                    : "border-violet-300/15 bg-violet-500/[0.045]"
                )}
              >
                <div className="flex items-start gap-3 p-3.5 pr-11">
                  {notification.actor_username ? (
                    <Link href={`/profile/${notification.actor_username}`} className="shrink-0">
                      <Avatar reserve="right" username={notification.actor_username} src={notification.actor_avatar} size="md" />
                    </Link>
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.035] text-violet-200/70">
                      <Icon size={17} />
                    </span>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      {href ? (
                        <Link href={href} onClick={() => markRead(notification)} className="min-w-0 flex-1">
                          <p className={cn("text-xs leading-5", notification.read_at ? "text-silver/70" : "font-semibold text-silver")}>
                            {notification.title}
                          </p>
                          {notification.body && <p className="mt-0.5 text-[11px] leading-5 text-mist/45">{notification.body}</p>}
                        </Link>
                      ) : (
                        <button onClick={() => markRead(notification)} className="min-w-0 flex-1 text-left">
                          <p className={cn("text-xs leading-5", notification.read_at ? "text-silver/70" : "font-semibold text-silver")}>
                            {notification.title}
                          </p>
                          {notification.body && <p className="mt-0.5 text-[11px] leading-5 text-mist/45">{notification.body}</p>}
                        </button>
                      )}
                      {!notification.read_at && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-300 shadow-[0_0_8px_#c4b5fd]" />}
                    </div>
                    {isInvite && (
                      <div className="mt-2.5">
                        <InvitationCard
                          invitationId={String(data.invitationId)}
                          roomName={typeof data.roomName === "string" ? data.roomName : notification.title}
                          inviter={notification.actor_username ?? "um viajante"}
                        />
                      </div>
                    )}
                    <p className="mt-1.5 flex items-center gap-1 text-[9px] text-mist/25">
                      {Icon && <Icon size={9} />} {timeAgo(notification.created_at)}
                      {notification.actor_username && <span>· #{notification.actor_username}</span>}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => remove(notification)}
                  disabled={busy === `delete:${notification.id}`}
                  className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full text-mist/30 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                  aria-label="Remover notificação"
                >
                  {busy === `delete:${notification.id}` ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                </button>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={clearAll}
        title="Limpar notificações"
        description="Todas as notificações serão removidas da sua lista. Esta ação não pode ser desfeita."
        confirmLabel="Limpar tudo"
        danger
        loading={busy === "clear"}
      />
    </div>
  );
}
