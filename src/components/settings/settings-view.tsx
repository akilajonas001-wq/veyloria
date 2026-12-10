"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  KeyRound,
  Loader2,
  MonitorSmartphone,
  Palette,
  Save,
  Shield,
  Sparkles,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ProfileEditButton } from "@/components/profile/profile-edit-button";
import { Avatar } from "@/components/avatar";
import { postJson, patchJson } from "@/lib/client";
import { accentTextStyle } from "@/lib/profile-color";
import { cn, formatDate, getPresenceLabel, isStaffRole, timeAgo } from "@/lib/utils";

export type SettingsProfile = {
  username: string;
  rpg_name: string | null;
  status_text: string | null;
  bio: string;
  avatar_url: string | null;
  cover_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  cover_position: number;
  accent_color: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  frame_name?: string | null;
  cover_frame_css_class?: string | null;
};

export type SettingsPreferences = {
  friendRequestsPrivacy: "all" | "friends" | "nobody";
  dmPrivacy: "all" | "friends" | "nobody";
  commentsPrivacy: "all" | "friends" | "nobody";
  friendsListPrivacy: "all" | "friends" | "nobody";
  onlinePrivacy: "all" | "friends" | "nobody";
  invitesPrivacy: "all" | "friends" | "nobody";
  profileDetailsPrivacy: "all" | "friends" | "nobody";
  presenceStatus: "online" | "away" | "invisible";
  showReadReceipts: boolean;
  notifyFriendRequests: boolean;
  notifyRoomInvites: boolean;
  notifyProfileLikes: boolean;
  notifyCommentLikes: boolean;
  notifyComments: boolean;
  notifyPrivateMessages: boolean;
  notifyModeration: boolean;
  notifyRooms: boolean;
  notifyTitlesFrames: boolean;
  reducedMotion: boolean;
  interfaceScale: number;
  profileSectionOrder: string[];
};

const TABS = [
  { key: "account" as const, label: "Conta", icon: UserRound },
  { key: "privacy" as const, label: "Privacidade", icon: Shield },
  { key: "notifications" as const, label: "Notificações", icon: Bell },
  { key: "appearance" as const, label: "Aparência", icon: Palette },
  { key: "profile" as const, label: "Perfil", icon: Sparkles },
];

const PRIVACY_OPTIONS = [
  { value: "all", label: "Todos" },
  { value: "friends", label: "Apenas aliados" },
  { value: "nobody", label: "Ninguém" },
];

const SECTION_LABELS: Record<string, string> = {
  about: "Sobre o personagem",
  sheets: "Fichas",
  friends: "Aliados",
  comments: "Comentários",
};

function PrivacyField({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-6 border-b border-white/[0.05] py-3.5 last:border-0">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-silver">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-mist/50">{description}</span>
      </span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="field w-40 shrink-0 !py-2 !text-[11px]">
        {PRIVACY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function SettingsView({
  account,
  profile,
  preferences: initialPreferences,
  activeSessions,
}: {
  account: { username: string; email: string; global_role: string; created_at: string; last_seen_at: string };
  profile: SettingsProfile;
  preferences: SettingsPreferences;
  activeSessions: number;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("account");
  const [preferences, setPreferences] = useState(initialPreferences);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState(account.email);
  const [accountPassword, setAccountPassword] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  function update<K extends keyof SettingsPreferences>(key: K, value: SettingsPreferences[K]) {
    setPreferences((current) => ({ ...current, [key]: value }));
  }

  function updateTextScale(value: number) {
    update("interfaceScale", value);
    document.documentElement.style.fontSize = `${value}%`;
    document.documentElement.style.setProperty("--text-scale", String(value / 100));
  }

  async function savePreferences() {
    setSaving(true);
    try {
      await patchJson("/api/settings", preferences);
      toast.success("Preferências salvas.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar as preferências.");
    } finally {
      setSaving(false);
    }
  }

  async function updateAccount(event: React.FormEvent) {
    event.preventDefault();
    setAccountBusy(true);
    try {
      await postJson("/api/settings/account", {
        action: "updateAccount",
        email: email.trim().toLowerCase() !== account.email ? email.trim().toLowerCase() : undefined,
        currentPassword: accountPassword,
      });
      toast.success("Dados da conta atualizados.");
      setAccountPassword("");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a conta.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    setPasswordBusy(true);
    try {
      await postJson("/api/settings/account", {
        action: "changePassword",
        currentPassword,
        newPassword,
        confirmPassword,
      });
      toast.success("Senha alterada. Outras sessões foram encerradas.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar a senha.");
    } finally {
      setPasswordBusy(false);
    }
  }

  async function logoutOthers() {
    setLogoutBusy(true);
    try {
      await postJson("/api/settings/account", { action: "logoutOthers" });
      toast.success("Outras sessões encerradas.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível encerrar as sessões.");
    } finally {
      setLogoutBusy(false);
    }
  }

  function moveSection(index: number, direction: -1 | 1) {
    const next = [...preferences.profileSectionOrder];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update("profileSectionOrder", next);
  }

  const canSavePreferences = tab === "privacy" || tab === "notifications" || tab === "appearance";

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-9">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.05] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-200/70">
            <Shield size={10} /> Centro de controle
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">Configurações</h1>
          <p className="mt-1 text-sm text-mist/55">Conta, privacidade, notificações e aparência da sua experiência.</p>
        </div>
        {canSavePreferences && (
          <Button onClick={savePreferences} disabled={saving}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {saving ? "Salvando..." : "Salvar preferências"}
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="flex gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-white/[0.02] p-1 lg:h-fit lg:flex-col">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[11px] font-medium transition",
                tab === key ? "bg-violet-500/15 text-violet-100" : "text-mist/45 hover:bg-white/[0.03] hover:text-silver"
              )}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-6">
          {tab === "account" && (
            <>
              <section className="soft-panel p-5 sm:p-6">
                <div className="mb-4 flex items-center gap-3">
                  <Avatar
                    reserve="right"
                    username={profile.username}
                    src={profile.avatar_url}
                    frameClass={profile.frame_css_class}
                    frameImage={profile.frame_image_url}
                    position={profile.avatar_framing}
                    size="md"
                  />
                  <div>
                    <h2 className="section-title flex items-center gap-2"><UserRound size={16} className="text-violet-300/70" /> Dados da conta</h2>
                    <p className="mt-0.5 text-[10px] text-mist/35">
                      Conta criada em {account.created_at ? formatDate(account.created_at) : "—"} · {isStaffRole(account.global_role) ? "Equipe de Veyloria" : "Viajante"} · visto {timeAgo(account.last_seen_at)}
                    </p>
                  </div>
                </div>
                <form onSubmit={updateAccount} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="field-label" htmlFor="account-username">Nome de usuário</label>
                      <input id="account-username" value={`#${account.username}`} readOnly disabled className="field cursor-not-allowed opacity-60" />
                      <p className="mt-1 text-[9px] text-mist/25">O nome de usuário é permanente. Apenas o nome de personagem pode ser alterado.</p>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="account-email">E-mail</label>
                      <input id="account-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="field" />
                      <p className="mt-1 text-[9px] text-mist/25">Usado para entrar e recuperar a conta.</p>
                    </div>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="account-password">Senha atual</label>
                    <input id="account-password" type="password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} className="field" placeholder="Confirme para salvar alterações" required />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" disabled={accountBusy || !accountPassword}>
                      {accountBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Salvar dados
                    </Button>
                  </div>
                </form>
              </section>

              <section className="soft-panel p-5 sm:p-6">
                <h2 className="section-title flex items-center gap-2"><KeyRound size={16} className="text-gold/70" /> Segurança e senha</h2>
                <form onSubmit={changePassword} className="mt-4 space-y-4">
                  <div>
                    <label className="field-label" htmlFor="current-password">Senha atual</label>
                    <input id="current-password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="field" required />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="field-label" htmlFor="new-password">Nova senha</label>
                      <input id="new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="field" minLength={8} required />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="confirm-password">Confirmar nova senha</label>
                      <input id="confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="field" minLength={8} required />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[10px] leading-relaxed text-mist/30">Ao alterar a senha, todas as outras sessões ativas serão encerradas por segurança.</p>
                    <Button type="submit" variant="secondary" disabled={passwordBusy || !currentPassword || !newPassword || !confirmPassword}>
                      {passwordBusy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Alterar senha
                    </Button>
                  </div>
                </form>
              </section>

              <section className="soft-panel p-5 sm:p-6">
                <h2 className="section-title flex items-center gap-2"><MonitorSmartphone size={16} className="text-ice/70" /> Sessões</h2>
                <p className="mt-2 text-[12px] leading-relaxed text-mist/50">
                  Você tem <strong className="text-silver">{activeSessions}</strong> sessão{activeSessions === 1 ? "" : "ões"} ativa{activeSessions === 1 ? "" : "s"}.
                  Encerrar as outras sessões remove o acesso de qualquer outro dispositivo imediatamente.
                </p>
                <div className="mt-4">
                  <Button variant="secondary" onClick={logoutOthers} disabled={logoutBusy || activeSessions <= 1}>
                    {logoutBusy ? <Loader2 size={14} className="animate-spin" /> : <MonitorSmartphone size={14} />} Encerrar outras sessões
                  </Button>
                </div>
              </section>
            </>
          )}

          {tab === "privacy" && (
            <section className="soft-panel p-5 sm:p-6">
              <div className="mb-3 flex items-center gap-2">
                <Shield size={16} className="text-violet-300/70" />
                <h2 className="section-title">Privacidade e visibilidade</h2>
              </div>
              <p className="mb-3 text-[11px] leading-relaxed text-mist/45">
                Escolha quem pode interagir com você. Aliados são amizades aceitas; ninguém bloqueia completamente a ação.
              </p>
              <PrivacyField label="Solicitações de amizade" description="Quem pode enviar pedidos para caminhar com você." value={preferences.friendRequestsPrivacy} onChange={(value) => update("friendRequestsPrivacy", value as SettingsPreferences["friendRequestsPrivacy"])} />
              <PrivacyField label="Mensagens diretas" description="Quem pode iniciar uma conversa privada com você." value={preferences.dmPrivacy} onChange={(value) => update("dmPrivacy", value as SettingsPreferences["dmPrivacy"])} />
              <PrivacyField label="Comentários no perfil" description="Quem pode comentar e curtir seu perfil." value={preferences.commentsPrivacy} onChange={(value) => update("commentsPrivacy", value as SettingsPreferences["commentsPrivacy"])} />
              <PrivacyField label="Lista de aliados" description="Quem pode ver seus aliados no perfil." value={preferences.friendsListPrivacy} onChange={(value) => update("friendsListPrivacy", value as SettingsPreferences["friendsListPrivacy"])} />
              <PrivacyField label="Detalhes do perfil" description="Biografia, fichas e detalhes do personagem." value={preferences.profileDetailsPrivacy} onChange={(value) => update("profileDetailsPrivacy", value as SettingsPreferences["profileDetailsPrivacy"])} />
              <PrivacyField label="Convites para salas" description="Quem pode convidar você para salas privadas." value={preferences.invitesPrivacy} onChange={(value) => update("invitesPrivacy", value as SettingsPreferences["invitesPrivacy"])} />
              <PrivacyField label="Status online" description="Quem pode ver sua presença e última atividade." value={preferences.onlinePrivacy} onChange={(value) => update("onlinePrivacy", value as SettingsPreferences["onlinePrivacy"])} />

              <div className="mt-5 grid gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
                <div>
                  <label className="field-label" htmlFor="presence-status">Sua presença</label>
                  <select id="presence-status" value={preferences.presenceStatus} onChange={(event) => update("presenceStatus", event.target.value as SettingsPreferences["presenceStatus"])} className="field text-xs">
                    <option value="online">Online</option>
                    <option value="away">Ausente</option>
                    <option value="invisible">Invisível</option>
                  </select>
                  <p className="mt-1 text-[9px] text-mist/25">{getPresenceLabel(preferences.presenceStatus)} é o estado exibido aos outros.</p>
                </div>
                <div className="flex items-end pb-1">
                  <Switch checked={preferences.showReadReceipts} onChange={(value) => update("showReadReceipts", value)} label="Confirmações de leitura" description="Compartilhar quando você leu mensagens." />
                </div>
              </div>
            </section>
          )}

          {tab === "notifications" && (
            <section className="soft-panel p-5 sm:p-6">
              <div className="mb-3 flex items-center gap-2">
                <Bell size={16} className="text-gold/70" />
                <h2 className="section-title">Notificações</h2>
              </div>
              <p className="mb-2 text-[11px] leading-relaxed text-mist/45">Escolha quais sinais deseja receber. Avisos de moderação e segurança permanecem sempre ativos.</p>
              <Switch checked={preferences.notifyFriendRequests} onChange={(value) => update("notifyFriendRequests", value)} label="Amizades" description="Solicitações e aceites de amizade." />
              <Switch checked={preferences.notifyPrivateMessages} onChange={(value) => update("notifyPrivateMessages", value)} label="Mensagens privadas" description="Novas mensagens diretas e menções em grupos." />
              <Switch checked={preferences.notifyRoomInvites} onChange={(value) => update("notifyRoomInvites", value)} label="Convites de salas" description="Convites para entrar em novas salas." />
              <Switch checked={preferences.notifyRooms} onChange={(value) => update("notifyRooms", value)} label="Atividade das salas" description="Pedidos, aprovações e atualizações das suas salas." />
              <Switch checked={preferences.notifyComments} onChange={(value) => update("notifyComments", value)} label="Comentários" description="Novos comentários no seu perfil." />
              <Switch checked={preferences.notifyProfileLikes} onChange={(value) => update("notifyProfileLikes", value)} label="Curtidas no perfil" description="Quando alguém curte seu perfil." />
              <Switch checked={preferences.notifyCommentLikes} onChange={(value) => update("notifyCommentLikes", value)} label="Curtidas em comentários" description="Quando alguém curte seus comentários." />
              <Switch checked={preferences.notifyModeration} onChange={(value) => update("notifyModeration", value)} label="Moderação" description="Avisos, advertências e decisões da equipe." />
              <Switch checked={preferences.notifyTitlesFrames} onChange={(value) => update("notifyTitlesFrames", value)} label="Títulos e molduras" description="Quando você recebe um novo colecionável." />
            </section>
          )}

          {tab === "appearance" && (
            <>
              <section className="soft-panel p-5 sm:p-6">
                <div className="mb-3 flex items-center gap-2">
                  <Palette size={16} className="text-violet-300/70" />
                  <h2 className="section-title">Aparência</h2>
                </div>
                <Switch checked={preferences.reducedMotion} onChange={(value) => update("reducedMotion", value)} label="Reduzir movimento" description="Desativa animações de fundo, molduras e efeitos de título." />
                <div className="border-t border-white/[0.05] pt-4">
                  <div className="mb-1 flex items-center justify-between">
                    <label className="field-label !mb-0" htmlFor="interface-scale">Tamanho do texto</label>
                    <span className="rounded-full border border-violet-300/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-200/80">{preferences.interfaceScale}%</span>
                  </div>
                  <p className="mb-3 text-[11px] leading-relaxed text-mist/55">
                    Ajusta o tamanho dos textos em todo o site. O padrão é 108%.
                  </p>
                  <input
                    id="interface-scale"
                    type="range"
                    min={85}
                    max={120}
                    step={1}
                    value={preferences.interfaceScale}
                    onChange={(event) => updateTextScale(Number(event.target.value))}
                    className="w-full accent-violet-500"
                  />
                  <div className="mt-1 flex justify-between text-[9px] text-mist/45"><span>Menor</span><span>Padrão</span><span>Maior</span></div>
                </div>
              </section>

              <section className="soft-panel p-5 sm:p-6">
                <h2 className="section-title flex items-center gap-2"><Sparkles size={16} className="text-gold/70" /> Ordem do perfil</h2>
                <p className="mt-1 text-[11px] text-mist/45">Defina a ordem das seções exibidas no seu perfil público.</p>
                <div className="mt-4 space-y-2">
                  {preferences.profileSectionOrder.map((key, index) => (
                    <div key={key} className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-violet-500/10 font-mono text-[10px] text-violet-200/70">{index + 1}</span>
                      <span className="flex-1 text-xs text-silver/85">{SECTION_LABELS[key] ?? key}</span>
                      <button onClick={() => moveSection(index, -1)} disabled={index === 0} className="grid h-6 w-6 place-items-center rounded text-mist/40 hover:bg-white/[0.05] hover:text-silver disabled:opacity-20" aria-label="Mover para cima">
                        <ChevronUp size={12} />
                      </button>
                      <button onClick={() => moveSection(index, 1)} disabled={index === preferences.profileSectionOrder.length - 1} className="grid h-6 w-6 place-items-center rounded text-mist/40 hover:bg-white/[0.05] hover:text-silver disabled:opacity-20" aria-label="Mover para baixo">
                        <ChevronDown size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {tab === "profile" && (
            <>
              <section className="soft-panel relative overflow-hidden p-5 sm:p-6">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-violet-500/[0.08] to-transparent" />
                <div className="relative flex flex-wrap items-center gap-4">
                  <Avatar
                    reserve="right"
                    username={profile.username}
                    src={profile.avatar_url}
                    frameClass={profile.frame_css_class}
                    frameImage={profile.frame_image_url}
                    position={profile.avatar_framing}
                    size="xl"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-xl font-semibold text-silver">#{profile.username}</h2>
                    {profile.rpg_name && <p className="font-accent text-lg italic" style={accentTextStyle(profile.accent_color)}>{profile.rpg_name}</p>}
                    <p className="mt-1 max-w-lg text-[11px] leading-relaxed text-mist/45 line-clamp-3">{profile.bio || "Sua biografia ainda está em branco."}</p>
                    <p className="mt-2 text-[9px] text-mist/30">Moldura equipada: {profile.frame_name || "nenhuma"}</p>
                  </div>
                </div>
                <div className="relative mt-5 flex flex-wrap gap-2">
                  <ProfileEditButton
                    profile={{
                      username: profile.username,
                      rpg_name: profile.rpg_name,
                      status_text: profile.status_text,
                      bio: profile.bio,
                      avatar_url: profile.avatar_url,
                      cover_url: profile.cover_url,
                      avatar_framing: profile.avatar_framing,
                      cover_position: profile.cover_position,
                      accent_color: profile.accent_color,
                      frame_css_class: profile.frame_css_class,
                      frame_image_url: profile.frame_image_url,
                      cover_frame_css_class: profile.cover_frame_css_class,
                    }}
                  />
                  <Link href={`/profile/${profile.username}`} className="btn-secondary text-sm">
                    <Eye size={15} /> Ver perfil público
                  </Link>
                </div>
              </section>

              <section className="rounded-2xl border border-violet-300/10 bg-violet-500/[0.035] p-5">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-200/60">Mais personalização</h2>
                <p className="mt-2 text-[11px] leading-relaxed text-mist/45">
                  Títulos e fichas de personagem são gerenciados no seu perfil. Molduras ficam na coleção pessoal, também no perfil.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/profile/${profile.username}`} className="btn-ghost !text-[11px]"><Sparkles size={12} /> Títulos e fichas</Link>
                  <Link href={`/profile/${profile.username}#sheets`} className="btn-ghost !text-[11px]">Fichas de personagem</Link>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
