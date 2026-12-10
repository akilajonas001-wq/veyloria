"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  Compass,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  Shield,
  User as UserIcon,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/logo";
import { Avatar } from "@/components/avatar";
import { HeaderSearch } from "@/components/header-search";
import { cn, isStaffRole } from "@/lib/utils";
import { parseFrameEffectStyle } from "@/lib/frames";
import { postJson } from "@/lib/client";
import type { AuthUser } from "@/types";

type Counts = {
  notifications: number;
  messages: number;
  friendRequests: number;
};

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="absolute -right-1.5 -top-1.5 grid min-h-[17px] min-w-[17px] place-items-center rounded-full border border-[#070a14] bg-gradient-to-br from-violet-400 to-indigo-600 px-1 text-[9px] font-bold text-white shadow">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function NavIcon({
  href,
  label,
  icon: Icon,
  count = 0,
  active,
}: {
  href: string;
  label: string;
  icon: typeof Bell;
  count?: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={cn(
        "relative grid h-9 w-9 place-items-center rounded-full border transition",
        active
          ? "border-violet-300/25 bg-violet-500/10 text-violet-200"
          : "border-transparent text-mist hover:border-white/10 hover:bg-white/[0.045] hover:text-silver"
      )}
    >
      <Icon size={17} />
      <Badge count={count} />
    </Link>
  );
}

export function AppShell({
  user,
  counts,
  children,
}: {
  user: AuthUser;
  counts: Counts;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [removingFrame, setRemovingFrame] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const headerFrameDisplay = Math.min(3.2, Math.max(2, Number(user.frame_display) || 2));
  const headerFrameReserve = (headerFrameDisplay - 1) * 0.5 * 2.25 + 0.3;

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(user.reduced_motion);
    document.documentElement.style.fontSize = `${user.interface_scale}%`;
    document.documentElement.style.setProperty("--text-scale", String(user.interface_scale / 100));
  }, [user.reduced_motion, user.interface_scale]);

  useEffect(() => {
    setMenuOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Presença: mantém o jogador online enquanto a aba estiver ativa.
  useEffect(() => {
    let cancelled = false;
    async function heartbeat() {
      try {
        await postJson("/api/presence", {});
      } catch {}
    }
    heartbeat();
    const interval = setInterval(() => {
      if (!cancelled && document.visibilityState === "visible") heartbeat();
    }, 40_000);
    const onVisible = () => { if (document.visibilityState === "visible") heartbeat(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // SSE: notificações e eventos chegam sem recarregar a página.
  useEffect(() => {
    let source: EventSource | null = null;
    let reconnect: ReturnType<typeof setTimeout> | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      source = new EventSource("/api/events");
      source.addEventListener("veyloria", (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data);
          window.dispatchEvent(new CustomEvent("veyloria:event", { detail: data }));
          const type = typeof data.type === "string" ? data.type : "";
          // Notificações e conversas alteram os contadores do cabeçalho.
          // O debounce evita uma recarga por mensagem em conversas ativas.
          if (type === "notification" || type.startsWith("conversation:")) {
            if (refreshTimer) clearTimeout(refreshTimer);
            refreshTimer = setTimeout(() => router.refresh(), 700);
          }
        } catch {}
      });
      source.onerror = () => {
        source?.close();
        source = null;
        if (!reconnect) reconnect = setTimeout(() => { reconnect = null; connect(); }, 3500);
      };
    }
    connect();
    return () => {
      source?.close();
      if (reconnect) clearTimeout(reconnect);
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [router]);

  async function logout() {
    try {
      await postJson("/api/auth/logout", {});
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Não foi possível sair agora.");
    }
  }

  async function removeFrame() {
    setRemovingFrame(true);
    try {
      await postJson("/api/frames", { action: "unequip", kind: "profile" });
      setProfileOpen(false);
      toast.success("Moldura removida.");
      router.refresh();
    } catch {
      toast.error("Não foi possível remover a moldura agora.");
    } finally {
      setRemovingFrame(false);
    }
  }

  const navigation = [
    { href: "/home", label: "Início", icon: Home },
    { href: "/explore", label: "Explorar", icon: Compass },
    { href: "/friends", label: "Amigos", icon: Users },
  ];

  return (
    <div className="relative min-h-screen">
      <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#070a14]/[0.88] backdrop-blur-2xl">
        <div className="mx-auto max-w-[1500px] px-4 sm:px-6">
          <div className="flex h-[62px] items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-6">
              <Link href="/home" className="shrink-0" aria-label="Página inicial"><Logo /></Link>
              <nav className="hidden items-center gap-1 md:flex">
                {navigation.map((item) => {
                  const active = pathname === item.href || (item.href !== "/home" && pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "relative rounded-lg px-3 py-2 text-xs font-medium transition",
                        active ? "text-silver" : "text-mist/55 hover:text-silver"
                      )}
                    >
                      {item.label}
                      {active && <span className="absolute inset-x-3 -bottom-[15px] h-px bg-gradient-to-r from-transparent via-violet-300/80 to-transparent" />}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="hidden flex-1 justify-center px-4 lg:flex">
              <HeaderSearch />
            </div>

            <div className="flex items-center gap-1.5">
              <div className="hidden items-center gap-1.5 sm:flex">
                <NavIcon href="/messages" label="Conversas" icon={MessageCircle} count={counts.messages} active={pathname.startsWith("/messages")} />
                <NavIcon href="/notifications" label="Notificações" icon={Bell} count={counts.notifications} active={pathname.startsWith("/notifications")} />
              </div>

              <div
                className="header-frame-reserve relative"
                ref={profileRef}
                style={{ "--header-frame-reserve": `${headerFrameReserve}rem` } as CSSProperties}
              >
                <button
                  onClick={() => setProfileOpen((value) => !value)}
                  className="flex items-center gap-2 rounded-full border border-transparent p-0.5 pr-1 transition hover:border-white/10 hover:bg-white/[0.04] sm:gap-2.5 sm:pr-2"
                  aria-expanded={profileOpen}
                >
                  <Avatar
                    username={user.username}
                    src={user.avatar_url}
                    frameClass={user.frame_css_class}
                    frameImage={user.frame_image_url}
                    frameDisplay={Number(user.frame_display) || 2}
                    frameEffect={
                      user.frame_effect_style && user.frame_effect_style !== "none"
                        ? {
                            style: parseFrameEffectStyle(user.frame_effect_style),
                            color: user.frame_effect_color ?? "#a78bfa",
                            intensity: Number(user.frame_effect_intensity ?? 1),
                          }
                        : null
                    }
                    frameEffect2={
                      user.frame_effect2_style && user.frame_effect2_style !== "none"
                        ? {
                            style: parseFrameEffectStyle(user.frame_effect2_style),
                            color: user.frame_effect2_color ?? "#7dd3fc",
                            intensity: Number(user.frame_effect2_intensity ?? 1),
                          }
                        : null
                    }
                    position={user.avatar_framing}
                    size="sm"
                    reserve="right"
                    priority
                  />
                  <span className="hidden max-w-[120px] text-left sm:block">
                    <span className="block truncate text-xs font-semibold text-silver">#{user.username}</span>
                    {user.rpg_name && <span className="block truncate text-[10px] text-mist/45">{user.rpg_name}</span>}
                  </span>
                  <ChevronDown size={12} className="hidden text-mist/40 sm:block" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-[calc(100%+10px)] w-60 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f1d] shadow-[0_30px_80px_-20px_rgba(0,0,0,1)]">
                    <div className="border-b border-white/[0.06] px-4 py-3.5">
                      <p className="text-sm font-semibold text-silver">#{user.username}</p>
                      <p className="mt-0.5 truncate text-[10px] text-mist/45">{user.email}</p>
                      <p className="mt-2 flex items-center gap-1 text-[9px] uppercase tracking-wider text-violet-300/50">
                        <span className="h-1 w-1 rounded-full bg-emerald-400" /> {user.status_text || "Viajante de Veyloria"}
                      </p>
                    </div>
                    <div className="p-1.5">
                      <Link href={`/profile/${user.username}`} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-mist transition hover:bg-white/[0.05] hover:text-silver">
                        <UserIcon size={14} /> Meu perfil
                      </Link>
                      <Link href="/settings?tab=profile" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-mist transition hover:bg-white/[0.05] hover:text-silver">
                        <UserIcon size={14} /> Editar perfil
                      </Link>
                      <Link href="/settings" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-mist transition hover:bg-white/[0.05] hover:text-silver">
                        <Settings size={14} /> Configurações
                      </Link>
                      {isStaffRole(user.global_role) && (
                        <Link href="/admin" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-gold/80 transition hover:bg-gold/[0.06] hover:text-gold">
                          <Shield size={14} /> Painel administrativo
                        </Link>
                      )}
                      {user.global_role === "platform_owner" && (
                        <Link href="/admin/molduras" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-cyan-200/80 transition hover:bg-cyan-400/[0.07] hover:text-cyan-100">
                          <Wand2 size={14} /> Estúdio de molduras
                        </Link>
                      )}
                      {(user.frame_css_class || user.frame_image_url) && (
                        <button
                          onClick={removeFrame}
                          disabled={removingFrame}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-mist/70 transition hover:bg-white/[0.04] hover:text-silver disabled:opacity-50"
                        >
                          <X size={14} /> {removingFrame ? "Removendo…" : "Remover moldura"}
                        </button>
                      )}
                      <div className="my-1 h-px bg-white/[0.06]" />
                      <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-rose-300/70 transition hover:bg-rose-500/[0.07] hover:text-rose-200">
                        <LogOut size={14} /> Sair da conta
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => setMenuOpen((value) => !value)}
                className="grid h-9 w-9 place-items-center rounded-full text-mist transition hover:bg-white/[0.05] hover:text-silver md:hidden"
                aria-label="Abrir menu"
              >
                {menuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          <div className="pb-2.5 lg:hidden">
            <HeaderSearch onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>

        {menuOpen && (
          <div className="border-t border-white/[0.06] bg-[#080b16]/[0.98] px-4 pb-4 pt-2 md:hidden">
            {navigation.map((item) => (
              <Link key={item.href} href={item.href} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-mist hover:bg-white/[0.04] hover:text-silver">
                <item.icon size={16} /> {item.label}
                {item.href === "/friends" && counts.friendRequests > 0 && <span className="ml-auto chip !text-[9px] text-violet-200">{counts.friendRequests}</span>}
              </Link>
            ))}
            <Link href="/messages" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-mist hover:bg-white/[0.04] hover:text-silver">
              <MessageCircle size={16} /> Conversas {counts.messages > 0 && <span className="ml-auto chip !text-[9px] text-violet-200">{counts.messages}</span>}
            </Link>
            <Link href="/notifications" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-mist hover:bg-white/[0.04] hover:text-silver">
              <Bell size={16} /> Notificações {counts.notifications > 0 && <span className="ml-auto chip !text-[9px] text-violet-200">{counts.notifications}</span>}
            </Link>
          </div>
        )}
      </header>

      <main className="relative pb-24 md:pb-0">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#080b16]/[0.94] pb-[env(safe-area-inset-bottom)] backdrop-blur-2xl md:hidden">
        <div className="grid grid-cols-5">
          {[
            { href: "/home", icon: Home, label: "Início" },
            { href: "/explore", icon: Compass, label: "Explorar" },
            { href: "/messages", icon: MessageCircle, label: "Chats", count: counts.messages },
            { href: "/notifications", icon: Bell, label: "Alertas", count: counts.notifications },
            { href: `/profile/${user.username}`, icon: UserIcon, label: "Perfil" },
          ].map((item) => {
            const active = pathname === item.href || (item.href !== "/home" && pathname.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[9px]", active ? "text-violet-200" : "text-mist/45")}>
                <span className="relative"><item.icon size={18} /><Badge count={item.count ?? 0} /></span>
                {item.label}
                {active && <span className="absolute -top-px h-px w-8 bg-violet-300/80" />}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
