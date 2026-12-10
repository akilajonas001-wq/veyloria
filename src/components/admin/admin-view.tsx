"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  BarChart3,
  Check,
  Flag,
  Gauge,
  KeyRound,
  Loader2,
  ScrollText,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { patchJson } from "@/lib/client";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";

export type AdminStats = {
  users: number;
  activeUsers: number;
  newUsers: number;
  rooms: number;
  messages: number;
  privateMessages: number;
  pendingReports: number;
  banned: number;
};

export type AdminReport = {
  id: string;
  target_type: string;
  target_id: string | null;
  reported_user_id: string | null;
  reason: string;
  description: string;
  status: string;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
  source: "user" | "automated";
  severity: "low" | "medium" | "high" | "critical";
  matched_terms: string[];
  snapshot_url: string | null;
  snapshot: Record<string, unknown> | null;
  reporter_username: string | null;
  reported_username: string | null;
  handled_username: string | null;
  target_preview: string | null;
};

type ReportSnapshotMember = {
  id: string;
  username: string;
  role: string;
  globalRole: string;
};

type ReportSnapshot = {
  members?: ReportSnapshotMember[];
  memberCount?: number;
  labels?: string[];
  terms?: string[];
};

export type AdminUser = {
  id: string;
  username: string;
  email: string;
  global_role: string;
  status: string;
  status_reason: string | null;
  suspended_until: string | null;
  created_at: string;
  last_seen_at: string;
  rpg_name: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  report_count: number;
  warning_count: number;
};

export type AdminLog = {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
  actor_username: string | null;
};

type Tab = "overview" | "reports" | "users" | "logs";

const REPORT_STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: "Pendente", className: "text-amber-200/80 border-amber-300/20 bg-amber-400/[0.08]" },
  in_review: { label: "Em análise", className: "text-ice/80 border-ice/20 bg-ice/[0.08]" },
  resolved: { label: "Resolvida", className: "text-emerald-200/80 border-emerald-300/20 bg-emerald-400/[0.08]" },
  rejected: { label: "Rejeitada", className: "text-mist/50 border-white/10 bg-white/[0.03]" },
};

const ROLE_LABEL: Record<string, string> = {
  platform_owner: "Fundador",
  admin: "Administração",
  moderator: "Moderação",
  user: "Viajante",
};

const STATUS_LABEL: Record<string, string> = {
  active: "Ativa",
  suspended: "Suspensa",
  banned: "Banida",
};

function targetLabel(type: string) {
  if (type === "room_message") return "Mensagem de sala";
  if (type === "private_message") return "Mensagem privada";
  if (type === "comment") return "Comentário";
  if (type === "room") return "Sala";
  if (type === "conversation") return "Grupo privado";
  if (type === "subroom") return "Sub-sala";
  return "Usuário";
}

const SEVERITY_LABEL: Record<string, { label: string; className: string }> = {
  low: { label: "Baixa", className: "text-sky-200/70 border-sky-300/20 bg-sky-400/[0.08]" },
  medium: { label: "Média", className: "text-amber-200/80 border-amber-300/20 bg-amber-400/[0.08]" },
  high: { label: "Alta", className: "text-rose-200/80 border-rose-300/25 bg-rose-400/[0.1]" },
  critical: { label: "Crítica", className: "text-rose-100 border-rose-400/40 bg-rose-500/[0.16]" },
};

function reportSnapshot(report: AdminReport | null): ReportSnapshot | null {
  if (!report || !report.snapshot || typeof report.snapshot !== "object") return null;
  return report.snapshot as ReportSnapshot;
}

export function AdminView({
  viewerRole,
  viewerId,
  stats,
  reports,
  users,
  logs,
  query,
}: {
  viewerRole: string;
  viewerId: string;
  stats: AdminStats;
  reports: AdminReport[];
  users: AdminUser[];
  logs: AdminLog[];
  query: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(stats.pendingReports ? "reports" : "overview");
  const [reportFilter, setReportFilter] = useState<"open" | "pending" | "closed" | "all">("open");
  const [userSearch, setUserSearch] = useState(query);
  const [userStatus, setUserStatus] = useState<"all" | "active" | "suspended" | "banned">("all");
  const [reportTarget, setReportTarget] = useState<AdminReport | null>(null);
  const [reportNote, setReportNote] = useState("");
  const [deleteContent, setDeleteContent] = useState(false);
  const [punish, setPunish] = useState<"none" | "suspend24" | "suspend72" | "ban">("none");
  const [banAllMembers, setBanAllMembers] = useState(false);
  const [banMemberId, setBanMemberId] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [userTarget, setUserTarget] = useState<AdminUser | null>(null);
  const [userAction, setUserAction] = useState<"warn" | "suspend" | "ban" | "unban" | "logoutSessions">("warn");
  const [userReason, setUserReason] = useState("");
  const [userHours, setUserHours] = useState(24);
  const [banHours, setBanHours] = useState(0);
  const [userBusy, setUserBusy] = useState(false);
  const [roleBusy, setRoleBusy] = useState<string | null>(null);

  const isOwner = viewerRole === "platform_owner";
  const isAdministrator = viewerRole === "platform_owner" || viewerRole === "admin";
  const activeSnapshot = reportSnapshot(reportTarget);
  const reportMembers = activeSnapshot?.members ?? [];
  const reportMemberCount = activeSnapshot?.memberCount ?? reportMembers.length;
  const canManageMembers = isOwner && Boolean(reportTarget) && ["room", "conversation"].includes(reportTarget?.target_type ?? "");

  const openReports = reports.filter((report) => report.status === "pending" || report.status === "in_review");

  const filteredReports = useMemo(() => {
    return reports.filter((report) => {
      if (reportFilter === "open") return report.status === "pending" || report.status === "in_review";
      if (reportFilter === "pending") return report.status === "pending";
      if (reportFilter === "closed") return report.status === "resolved" || report.status === "rejected";
      return true;
    });
  }, [reports, reportFilter]);

  const filteredUsers = useMemo(() => {
    const term = userSearch.trim().toLowerCase();
    return users.filter((user) => {
      if (userStatus !== "all" && user.status !== userStatus) return false;
      if (!term) return true;
      return user.username.toLowerCase().includes(term) || user.email.toLowerCase().includes(term) || user.rpg_name?.toLowerCase().includes(term);
    });
  }, [users, userSearch, userStatus]);

  function openReport(report: AdminReport) {
    setReportTarget(report);
    setReportNote(report.resolution_note ?? "");
    setDeleteContent(false);
    setPunish("none");
    setBanAllMembers(false);
    setBanMemberId("");
  }

  async function submitReport(action: "review" | "resolve" | "reject") {
    if (!reportTarget) return;
    if (action === "resolve" && deleteContent && reportTarget.target_type === "room" && reportNote.trim().length < 10) {
      toast.error("Informe o motivo da exclusão. Ele será enviado ao proprietário da sala.");
      return;
    }
    setReportBusy(true);
    try {
      await patchJson(`/api/admin/reports/${reportTarget.id}`, {
        action,
        note: reportNote.trim() || undefined,
        deleteContent: action === "resolve" ? deleteContent : false,
        ban: action === "resolve" && punish === "ban",
        suspendHours:
          action === "resolve" && punish === "suspend24"
            ? 24
            : action === "resolve" && punish === "suspend72"
              ? 72
              : undefined,
        banAllMembers: action === "resolve" ? banAllMembers : false,
        banUserId: action === "resolve" && banMemberId ? banMemberId : undefined,
      });
      toast.success(
        action === "review" ? "Denúncia marcada em análise." : action === "resolve" ? "Denúncia resolvida." : "Denúncia rejeitada."
      );
      setReportTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
    } finally {
      setReportBusy(false);
    }
  }

  function openUserAction(user: AdminUser, action: "warn" | "suspend" | "ban" | "unban" | "logoutSessions") {
    setUserTarget(user);
    setUserAction(action);
    setUserReason("");
    setUserHours(24);
    setBanHours(0);
  }

  async function submitUserAction() {
    if (!userTarget) return;
    setUserBusy(true);
    try {
      await patchJson(`/api/admin/users/${userTarget.id}`, {
        action: userAction,
        reason: userReason.trim() || undefined,
        hours: userAction === "suspend" ? userHours : undefined,
        durationHours: userAction === "ban" ? banHours : undefined,
      });
      toast.success("Ação aplicada ao usuário.");
      setUserTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
    } finally {
      setUserBusy(false);
    }
  }

  async function changeRole(user: AdminUser, role: string) {
    setRoleBusy(user.id);
    try {
      await patchJson(`/api/admin/users/${user.id}`, { action: "setRole", role });
      toast.success(`Cargo de #${user.username} atualizado.`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar o cargo.");
    } finally {
      setRoleBusy(null);
    }
  }

  const statCards = [
    { label: "Viajantes", value: stats.users, hint: `${stats.newUsers} novos em 7 dias`, icon: Users },
    { label: "Ativos", value: stats.activeUsers, hint: `${stats.banned} banidos`, icon: Activity },
    { label: "Salas", value: stats.rooms, hint: "mundos abertos", icon: Sparkles },
    { label: "Denúncias abertas", value: stats.pendingReports, hint: "precisam de atenção", icon: Flag },
  ];

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:py-9">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-gold/15 bg-gold/[0.05] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-gold/70">
            <Shield size={10} /> {ROLE_LABEL[viewerRole] ?? "Equipe"}
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">Painel administrativo</h1>
          <p className="mt-1 text-sm text-mist/55">Moderação global, denúncias e saúde da comunidade de Veyloria.</p>
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
          {[
            { key: "overview" as const, label: "Visão geral", icon: Gauge },
            { key: "reports" as const, label: `Denúncias${openReports.length ? ` (${openReports.length})` : ""}`, icon: Flag },
            { key: "users" as const, label: "Usuários", icon: Users },
            { key: "logs" as const, label: "Registros", icon: ScrollText },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium transition",
                tab === key ? "bg-gold/10 text-gold" : "text-mist/45 hover:text-silver"
              )}
            >
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statCards.map(({ label, value, hint, icon: Icon }) => (
              <div key={label} className="soft-panel p-4">
                <div className="flex items-start justify-between">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold/[0.07] text-gold/70"><Icon size={16} /></span>
                  <span className="text-[9px] text-mist/30">{hint}</span>
                </div>
                <p className="mt-3 font-display text-2xl font-semibold text-silver">{value.toLocaleString("pt-BR")}</p>
                <p className="text-[10px] uppercase tracking-[0.14em] text-mist/35">{label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="soft-panel p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="section-title flex items-center gap-2"><AlertTriangle size={15} className="text-amber-300/70" /> Denúncias recentes</h2>
                <button onClick={() => setTab("reports")} className="text-[10px] text-gold/60 hover:text-gold">Ver todas</button>
              </div>
              {openReports.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-[11px] text-mist/35">Nenhuma denúncia aberta. A comunidade está em paz.</p>
              ) : (
                <div className="space-y-2">
                  {openReports.slice(0, 4).map((report) => (
                    <button key={report.id} onClick={() => { setTab("reports"); openReport(report); }} className="flex w-full items-start gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.015] p-3 text-left transition hover:border-amber-300/20 hover:bg-amber-400/[0.03]">
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-400/10 text-amber-200/70"><Flag size={11} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-medium text-silver">{report.reason}</span>
                        <span className="block truncate text-[10px] text-mist/35">{targetLabel(report.target_type)} · {report.source === "automated" ? "sistema" : `por #${report.reporter_username}`}</span>
                      </span>
                      <span className="shrink-0 text-[9px] text-mist/25">{timeAgo(report.created_at)}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="soft-panel p-5">
              <h2 className="section-title mb-3 flex items-center gap-2"><BarChart3 size={15} className="text-ice/70" /> Movimento da comunidade</h2>
              <dl className="grid grid-cols-2 gap-2">
                {[
                  { label: "Mensagens em salas", value: stats.messages },
                  { label: "Mensagens privadas", value: stats.privateMessages },
                  { label: "Novos viajantes (7d)", value: stats.newUsers },
                  { label: "Contas banidas", value: stats.banned },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-white/[0.05] bg-white/[0.015] p-3">
                    <dd className="font-display text-lg font-semibold text-silver">{item.value.toLocaleString("pt-BR")}</dd>
                    <dt className="text-[9px] uppercase tracking-[0.12em] text-mist/35">{item.label}</dt>
                  </div>
                ))}
              </dl>
              <div className="mt-4 border-t border-white/[0.06] pt-3">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-mist/35">Últimas ações</h3>
                <div className="mt-2 space-y-1.5">
                  {logs.slice(0, 4).map((log) => (
                    <p key={log.id} className="flex items-center gap-2 text-[10px] text-mist/40">
                      <ShieldCheck size={10} className="shrink-0 text-emerald-300/50" />
                      <span className="truncate">{log.action} · {log.actor_username ? `#${log.actor_username}` : "sistema"}</span>
                      <span className="ml-auto shrink-0 text-mist/20">{timeAgo(log.created_at)}</span>
                    </p>
                  ))}
                  {logs.length === 0 && <p className="text-[10px] text-mist/25">Nenhum registro ainda.</p>}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div>
          <div className="mb-4 flex flex-wrap gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
            {[
              { key: "open" as const, label: `Abertas (${openReports.length})` },
              { key: "pending" as const, label: "Pendentes" },
              { key: "closed" as const, label: "Encerradas" },
              { key: "all" as const, label: `Todas (${reports.length})` },
            ].map((item) => (
              <button key={item.key} onClick={() => setReportFilter(item.key)} className={cn("rounded-lg px-3 py-1.5 text-[11px] font-medium transition", reportFilter === item.key ? "bg-gold/10 text-gold" : "text-mist/45 hover:text-silver")}>
                {item.label}
              </button>
            ))}
          </div>

          {filteredReports.length === 0 ? (
            <EmptyState icon={Flag} title="Nenhuma denúncia" description="Não há denúncias neste filtro. A comunidade está sob controle." />
          ) : (
            <div className="space-y-3">
              {filteredReports.map((report) => {
                const status = REPORT_STATUS[report.status] ?? REPORT_STATUS.pending;
                const severity = SEVERITY_LABEL[report.severity] ?? SEVERITY_LABEL.low;
                const automated = report.source === "automated";
                return (
                  <article key={report.id} className="soft-panel p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl border", automated ? severity.className : status.className)}>
                        {automated ? <AlertTriangle size={14} /> : <Flag size={14} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-silver">{report.reason}</h3>
                          {automated && <span className="chip !border-rose-300/25 !bg-rose-400/[0.08] !px-2 !py-0.5 !text-[8px] !text-rose-200/80">Automático</span>}
                          {automated && <span className={cn("chip !px-2 !py-0.5 !text-[8px]", severity.className)}>{severity.label}</span>}
                          <span className={cn("chip !px-2 !py-0.5 !text-[8px]", status.className)}>{status.label}</span>
                          <span className="chip !px-2 !py-0.5 !text-[8px]">{targetLabel(report.target_type)}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-5 text-mist/55">{report.description}</p>
                        {report.target_preview && (
                          <p className="mt-1.5 rounded-lg border border-white/[0.05] bg-black/20 px-2.5 py-1.5 text-[10px] italic text-mist/40">“{report.target_preview}”</p>
                        )}
                        {automated && report.matched_terms.length > 0 && (
                          <p className="mt-1.5 text-[9px] text-rose-200/50">Termos: {report.matched_terms.slice(0, 8).join(" · ")}</p>
                        )}
                        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-mist/30">
                          {automated ? (
                            <span>Detecção automática pelo filtro de conteúdo</span>
                          ) : (
                            <span>Denunciado por <Link href={`/profile/${report.reporter_username}`} className="text-violet-300/60 hover:text-violet-200">#{report.reporter_username}</Link></span>
                          )}
                          {report.reported_username && <span>Alvo: <Link href={`/profile/${report.reported_username}`} className="text-amber-300/60 hover:text-amber-200">#{report.reported_username}</Link></span>}
                          <span>{formatDateTime(report.created_at)}</span>
                          {report.handled_username && <span>por #{report.handled_username}</span>}
                        </p>
                      </div>
                      {automated && report.snapshot_url && (
                        <button
                          type="button"
                          onClick={() => openReport(report)}
                          className="group relative h-20 w-36 shrink-0 overflow-hidden rounded-lg border border-white/[0.08]"
                          title="Ver captura do conteúdo sinalizado"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={report.snapshot_url} alt="Captura do conteúdo sinalizado" className="h-full w-full object-cover" loading="lazy" />
                          <span className="absolute inset-0 grid place-items-center bg-black/55 text-[9px] font-semibold uppercase tracking-[0.12em] text-white opacity-0 transition group-hover:opacity-100">
                            Ver captura
                          </span>
                        </button>
                      )}
                      <Button variant="secondary" className="!px-3 !py-1.5 !text-[10px]" onClick={() => openReport(report)} disabled={report.status === "resolved" || report.status === "rejected"}>
                        Analisar
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "users" && (
        <div>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist/35" />
              <input value={userSearch} onChange={(event) => setUserSearch(event.target.value)} className="field !pl-9" placeholder="Buscar por usuário, e-mail ou personagem..." aria-label="Buscar usuários" />
            </div>
            <select value={userStatus} onChange={(event) => setUserStatus(event.target.value as typeof userStatus)} className="field w-full text-xs sm:w-40">
              <option value="all">Todos os status</option>
              <option value="active">Ativos</option>
              <option value="suspended">Suspensos</option>
              <option value="banned">Banidos</option>
            </select>
          </div>

          {filteredUsers.length === 0 ? (
            <EmptyState icon={Users} title="Nenhum usuário" description="Ajuste a busca ou o filtro de status." />
          ) : (
            <div className="space-y-2">
              {filteredUsers.map((user) => (
                <article key={user.id} className="soft-panel flex flex-wrap items-center gap-3 p-3.5">
                  <Avatar reserve="right" username={user.username} src={user.avatar_url} frameClass={user.frame_css_class} frameImage={user.frame_image_url} position={user.avatar_framing} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/profile/${user.username}`} className="truncate text-xs font-semibold text-silver hover:text-violet-200">#{user.username}</Link>
                      <span className={cn("chip !px-2 !py-0.5 !text-[8px]", user.status === "banned" ? "text-rose-300/70" : user.status === "suspended" ? "text-amber-200/70" : "text-emerald-200/60")}>{STATUS_LABEL[user.status] ?? user.status}</span>
                      <span className="chip !px-2 !py-0.5 !text-[8px]">{ROLE_LABEL[user.global_role] ?? user.global_role}</span>
                      {user.report_count > 0 && <span className="text-[9px] text-rose-300/50">{user.report_count} denúncia{user.report_count === 1 ? "" : "s"}</span>}
                      {user.warning_count > 0 && <span className="text-[9px] text-amber-200/60">{user.warning_count} de 3 advertência{user.warning_count === 1 ? "" : "s"}</span>}
                    </div>
                    <p className="truncate text-[10px] text-mist/35">{user.email} · {user.rpg_name || STATUS_LABEL[user.status] || user.status} · entrou {timeAgo(user.created_at)}</p>
                    {user.status_reason && <p className="truncate text-[9px] text-amber-200/40">Motivo: {user.status_reason}</p>}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {isOwner && user.id !== viewerId && (
                      <select
                        value={user.global_role}
                        onChange={(event) => changeRole(user, event.target.value)}
                        disabled={roleBusy === user.id}
                        className="field w-36 !py-1.5 !text-[10px]"
                        aria-label={`Cargo de ${user.username}`}
                      >
                        <option value="user">Viajante</option>
                        <option value="moderator">Moderação</option>
                        <option value="admin">Administração</option>
                        <option value="platform_owner">Dono da plataforma</option>
                      </select>
                    )}
                    {user.status !== "banned" && user.global_role !== "platform_owner" && (isOwner || user.global_role !== "admin") && (
                      <button onClick={() => openUserAction(user, "warn")} className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] text-amber-200/70 transition hover:bg-amber-500/10" title="Advertir">
                        <AlertTriangle size={10} /> Advertir
                      </button>
                    )}
                    {isOwner && user.status !== "banned" && user.global_role !== "platform_owner" && (
                      <button onClick={() => openUserAction(user, "ban")} className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] text-rose-300/70 transition hover:bg-rose-500/10" title="Banir">
                        <Ban size={10} /> Banir
                      </button>
                    )}
                    {isOwner && user.status === "banned" && (
                      <button onClick={() => openUserAction(user, "unban")} className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] text-emerald-200/80 transition hover:bg-emerald-500/20">
                        <ShieldCheck size={10} /> Reativar
                      </button>
                    )}
                    <button onClick={() => openUserAction(user, "logoutSessions")} className="grid h-6 w-6 place-items-center rounded-full text-mist/35 transition hover:bg-white/[0.06] hover:text-silver" title="Encerrar sessões">
                      <KeyRound size={10} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "logs" && (
        <div>
          {logs.length === 0 ? (
            <EmptyState icon={ScrollText} title="Nenhum registro" description="Ações administrativas aparecerão aqui com autor, alvo e horário." />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.015]">
              {logs.map((log) => (
                <div key={log.id} className="flex items-start gap-3 border-b border-white/[0.04] px-4 py-3 last:border-0">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold/[0.07] text-gold/60"><ShieldCheck size={12} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-silver/80"><span className="font-mono text-[10px] text-gold/60">{log.action}</span> {log.target_type ? `em ${log.target_type}` : ""} {log.target_id ? `· ${log.target_id.slice(0, 8)}` : ""}</p>
                    <p className="mt-0.5 truncate text-[9px] text-mist/30">{Object.keys(log.details || {}).length ? JSON.stringify(log.details).slice(0, 140) : "sem detalhes"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[9px] text-mist/35">{log.actor_username ? `#${log.actor_username}` : "sistema"}</p>
                    <p className="text-[8px] text-mist/20">{formatDateTime(log.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Analisar denúncia"
        description={reportTarget ? `${targetLabel(reportTarget.target_type)} · ${reportTarget.reason}` : ""}
        size="lg"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => submitReport("review")} disabled={reportBusy}>Em análise</Button>
            <Button variant="secondary" onClick={() => submitReport("reject")} disabled={reportBusy}>Rejeitar</Button>
            <Button onClick={() => submitReport("resolve")} disabled={reportBusy}>
              {reportBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Resolver
            </Button>
          </div>
        }
      >
        {reportTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-3">
              <p className="text-[10px] uppercase tracking-[0.16em] text-mist/30">
                {reportTarget.source === "automated" ? "Resumo da detecção" : "Descrição do denunciante"}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-[12px] leading-5 text-mist/70">{reportTarget.description}</p>
              {reportTarget.source === "automated" && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className={cn("chip !px-2 !py-0.5 !text-[8px]", (SEVERITY_LABEL[reportTarget.severity] ?? SEVERITY_LABEL.low).className)}>
                    Severidade {(SEVERITY_LABEL[reportTarget.severity] ?? SEVERITY_LABEL.low).label}
                  </span>
                  {(activeSnapshot?.labels ?? []).map((label) => (
                    <span key={label} className="chip !border-rose-300/20 !bg-rose-400/[0.07] !px-2 !py-0.5 !text-[8px] !text-rose-200/70">{label}</span>
                  ))}
                </div>
              )}
              {reportTarget.target_preview && (
                <p className="mt-2 rounded-lg border border-white/[0.05] bg-black/20 px-2.5 py-1.5 text-[10px] italic text-mist/40">“{reportTarget.target_preview}”</p>
              )}
              <p className="mt-2 text-[9px] text-mist/30">
                {reportTarget.source === "automated" ? (
                  <span>Detecção automática pelo filtro de conteúdo</span>
                ) : reportTarget.reporter_username ? (
                  <>Por <Link href={`/profile/${reportTarget.reporter_username}`} className="text-violet-300/60">#{reportTarget.reporter_username}</Link></>
                ) : (
                  <span>Denunciante removido</span>
                )}
                {reportTarget.reported_username && <> · contra <Link href={`/profile/${reportTarget.reported_username}`} className="text-amber-300/60">#{reportTarget.reported_username}</Link></>}
                {" · "}{formatDateTime(reportTarget.created_at)}
              </p>
              {reportTarget.source === "automated" && reportTarget.matched_terms.length > 0 && (
                <p className="mt-1.5 text-[9px] text-rose-200/45">Termos: {reportTarget.matched_terms.join(" · ")}</p>
              )}
            </div>

            {reportTarget.target_type === "room" && reportTarget.target_id && (
              <Link
                href={`/rooms/${reportTarget.target_id}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gold/20 bg-gold/[0.06] px-3 py-2.5 text-[11px] font-semibold text-gold/85 transition hover:bg-gold/[0.11]"
              >
                <Shield size={12} /> Abrir sala no modo fundador <ArrowUpRight size={12} />
              </Link>
            )}

            {reportTarget.source === "automated" && reportTarget.snapshot_url && (
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={reportTarget.snapshot_url} alt="Captura automática da sala ou grupo" className="w-full object-cover" loading="lazy" />
                <p className="px-3 py-2 text-[9px] text-mist/30">Captura gerada no momento da detecção. O conteúdo não foi verificado por humanos.</p>
              </div>
            )}

            <div>
              <label className="field-label" htmlFor="report-note">Nota interna / resposta</label>
              <textarea
                id="report-note"
                value={reportNote}
                onChange={(event) => setReportNote(event.target.value)}
                maxLength={1000}
                className="field min-h-24 resize-y"
                placeholder={reportTarget.source === "automated" ? "Registre a decisão da equipe. O proprietário não é avisado automaticamente." : "Explique a decisão. O denunciante receberá um aviso."}
              />
            </div>

            {canManageMembers && (
              <div className="space-y-3 rounded-xl border border-rose-300/15 bg-rose-500/[0.04] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-rose-200/60">Ações sobre os membros</p>
                <label className="flex items-start gap-2 text-[11px] leading-5 text-mist/65">
                  <input
                    type="checkbox"
                    checked={banAllMembers}
                    onChange={(event) => {
                      setBanAllMembers(event.target.checked);
                      if (event.target.checked) setBanMemberId("");
                    }}
                    className="mt-0.5 accent-rose-500"
                  />
                  <span>
                    Banir todos os membros comuns deste alvo <span className="text-rose-200/60">({reportMemberCount})</span>.
                    <span className="block text-[9px] text-mist/35">Contas da equipe e o dono da plataforma são preservados. Banimentos são globais e encerram as sessões.</span>
                  </span>
                </label>
                <div>
                  <label className="field-label" htmlFor="report-ban-member">Banir um membro específico</label>
                  <select
                    id="report-ban-member"
                    value={banMemberId}
                    onChange={(event) => {
                      setBanMemberId(event.target.value);
                      if (event.target.value) setBanAllMembers(false);
                    }}
                    disabled={banAllMembers}
                    className="field text-xs disabled:opacity-40"
                  >
                    <option value="">Nenhum</option>
                    {reportMembers.map((member) => (
                      <option key={member.id} value={member.id} disabled={member.globalRole !== "user"}>
                        #{member.username} · {member.role}{member.globalRole !== "user" ? " (equipe)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                {banAllMembers && (
                  <p className="rounded-lg border border-rose-300/20 bg-rose-500/[0.08] px-2.5 py-1.5 text-[10px] leading-5 text-rose-100/70">
                    Atenção: esta ação banirá {reportMemberCount} conta(s) de uma vez. Revise a captura antes de confirmar.
                  </p>
                )}
              </div>
            )}

            {isOwner && reportTarget.reported_username && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="field-label" htmlFor="report-punish">Punição do proprietário</label>
                  <select id="report-punish" value={punish} onChange={(event) => setPunish(event.target.value as typeof punish)} className="field text-xs">
                    <option value="none">Nenhuma</option>
                    <option value="suspend24">Suspender 24 horas</option>
                    <option value="suspend72">Suspender 72 horas</option>
                    <option value="ban">Banir permanentemente</option>
                  </select>
                </div>
                {isAdministrator && (
                  <label className="flex items-end gap-2 pb-2.5 text-[11px] text-mist/55">
                    <input type="checkbox" checked={deleteContent} onChange={(event) => setDeleteContent(event.target.checked)} className="accent-rose-500" />
                    {reportTarget.target_type === "room"
                      ? "Excluir a sala sinalizada"
                      : reportTarget.target_type === "conversation"
                        ? "Excluir o grupo sinalizado"
                        : reportTarget.target_type === "subroom"
                          ? "Excluir a sub-sala sinalizada"
                          : "Excluir o conteúdo denunciado"}
                  </label>
                )}
              </div>
            )}
            {(!isOwner || !reportTarget.reported_username) && (
              <label className="flex items-center gap-2 text-[11px] text-mist/55">
                <input
                  type="checkbox"
                  checked={deleteContent}
                  onChange={(event) => setDeleteContent(event.target.checked)}
                  className="accent-rose-500"
                  disabled={["room", "conversation", "subroom"].includes(reportTarget.target_type) && !isAdministrator}
                />
                {reportTarget.target_type === "room"
                  ? "Excluir a sala sinalizada, se aplicável"
                  : reportTarget.target_type === "conversation"
                    ? "Excluir o grupo sinalizado, se aplicável"
                    : reportTarget.target_type === "subroom"
                      ? "Excluir a sub-sala sinalizada, se aplicável"
                      : "Excluir o conteúdo denunciado, se aplicável"}
                {["room", "conversation", "subroom"].includes(reportTarget.target_type) && !isAdministrator && (
                  <span className="text-[9px] text-mist/30">(apenas administração)</span>
                )}
              </label>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(userTarget)}
        onClose={() => setUserTarget(null)}
        title={
          userAction === "warn"
            ? "Advertir conta"
            : userAction === "suspend"
              ? "Suspender conta"
              : userAction === "ban"
                ? "Banir conta"
                : userAction === "unban"
                  ? "Reativar conta"
                  : "Encerrar sessões"
        }
        description={userTarget ? `#${userTarget.username} · ${userTarget.email} · ${userTarget.warning_count} de 3 advertências ativas` : ""}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setUserTarget(null)} disabled={userBusy}>Cancelar</Button>
            <Button variant={userAction === "ban" ? "danger" : "primary"} onClick={submitUserAction} disabled={userBusy || (userAction === "warn" && userReason.trim().length < 3)}>
              {userBusy ? <Loader2 size={14} className="animate-spin" /> : userAction === "ban" ? <Ban size={14} /> : userAction === "warn" ? <AlertTriangle size={14} /> : <Check size={14} />}
              Confirmar
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {userAction === "warn" && (
            <div className="rounded-xl border border-amber-300/15 bg-amber-500/[0.05] p-3 text-[11px] leading-relaxed text-mist/60">
              {isOwner
                ? "O dono da plataforma pode advertir a qualquer momento. As advertências não expiram e a terceira resulta em banimento permanente."
                : "A 1ª advertência vale por 1 dia; a 2ª vale por 3 dias; a 3ª resulta em banimento permanente."}
              {userTarget && (
                <p className="mt-1 text-amber-200/70">
                  Esta será a advertência {Math.min(userTarget.warning_count + 1, 3)} de 3.
                </p>
              )}
            </div>
          )}
          {userAction === "ban" && (
            <div>
              <label className="field-label" htmlFor="ban-duration">Duração do banimento</label>
              <select id="ban-duration" value={banHours} onChange={(event) => setBanHours(Number(event.target.value))} className="field text-xs">
                <option value={0}>Permanente</option>
                <option value={24}>1 dia</option>
                <option value={72}>3 dias</option>
                <option value={168}>7 dias</option>
                <option value={720}>30 dias</option>
                <option value={8760}>1 ano</option>
              </select>
            </div>
          )}
          {userAction === "suspend" && (
            <div>
              <label className="field-label" htmlFor="suspend-hours">Duração</label>
              <select id="suspend-hours" value={userHours} onChange={(event) => setUserHours(Number(event.target.value))} className="field text-xs">
                <option value={24}>24 horas</option>
                <option value={72}>72 horas</option>
                <option value={168}>7 dias</option>
                <option value={720}>30 dias</option>
              </select>
            </div>
          )}
          {(userAction === "warn" || userAction === "suspend" || userAction === "ban") && (
            <div>
              <label className="field-label" htmlFor="user-reason">Motivo</label>
              <textarea id="user-reason" value={userReason} onChange={(event) => setUserReason(event.target.value)} maxLength={500} className="field min-h-24 resize-y" placeholder="Descreva o motivo. O usuário verá esta mensagem." />
            </div>
          )}
          {userAction === "unban" && <p className="text-[12px] leading-relaxed text-mist/55">A conta voltará ao estado ativo e o usuário poderá entrar novamente.</p>}
          {userAction === "logoutSessions" && <p className="text-[12px] leading-relaxed text-mist/55">Todas as sessões ativas deste usuário serão encerradas imediatamente.</p>}
        </div>
      </Modal>
    </div>
  );
}
