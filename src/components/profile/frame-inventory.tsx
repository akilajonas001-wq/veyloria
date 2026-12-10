"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Image as ImageIcon,
  Loader2,
  Lock,
  Shield,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { postJson } from "@/lib/client";
import {
  FRAME_GROUP_META,
  FRAME_GROUP_ORDER,
  type FrameGroup,
} from "@/lib/frames";
import { cn } from "@/lib/utils";

export type InventoryFrame = {
  id: string;
  name: string;
  category: string;
  group: FrameGroup;
  kind: "profile" | "cover";
  description: string | null;
  css_class: string | null;
  image_url: string | null;
  owned: boolean;
  equipped: boolean;
  lockLabel?: string | null;
  progress?: number | null;
};

const GROUP_ICON = {
  traveler: Sparkles,
  staff: Shield,
  dominus: Crown,
} satisfies Record<FrameGroup, typeof Sparkles>;

const GROUP_ICON_CLASS: Record<FrameGroup, string> = {
  traveler: "text-violet-200/80",
  staff: "text-sky-200/80",
  dominus: "text-gold/80",
};

const COLLAPSED_LIMIT = 4;

export function FrameInventory({
  username,
  avatarUrl,
  framing,
  coverUrl,
  coverPosition,
  frames: initialFrames,
  coverFrames: initialCoverFrames,
  studio = false,
}: {
  username: string;
  avatarUrl: string | null;
  framing: { x: number; y: number; zoom: number };
  coverUrl: string | null;
  coverPosition: number;
  frames: InventoryFrame[];
  coverFrames: InventoryFrame[];
  studio?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"profile" | "cover">("profile");
  const [profileFrames, setProfileFrames] = useState(initialFrames);
  const [coverFrames, setCoverFrames] = useState(initialCoverFrames);
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  async function setEquipped(frame: InventoryFrame, equipped: boolean) {
    const update = frame.kind === "cover" ? setCoverFrames : setProfileFrames;
    setBusy(frame.id);
    try {
      if (!equipped) {
        await postJson("/api/frames", { action: "unequip", kind: frame.kind });
        update((current) => current.map((item) => ({ ...item, equipped: false })));
        toast.success(frame.kind === "cover" ? "Moldura de capa removida." : "Moldura removida.");
      } else {
        await postJson("/api/frames", { action: "equip", frameId: frame.id, kind: frame.kind });
        update((current) => current.map((item) => ({ ...item, equipped: item.id === frame.id })));
        toast.success(
          frame.kind === "cover"
            ? `Moldura de capa “${frame.name}” equipada.`
            : `Moldura “${frame.name}” equipada.`
        );
      }
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar a moldura.");
    } finally {
      setBusy(null);
    }
  }

  /** Clicar de novo na moldura equipada a remove; clicar em outra troca a moldura. */
  function equip(frame: InventoryFrame) {
    return setEquipped(frame, !frame.equipped);
  }

  function remove(frame: InventoryFrame) {
    if (!frame.equipped) return;
    return setEquipped(frame, false);
  }

  const currentFrames = tab === "profile" ? profileFrames : coverFrames;
  const equippedFrame = currentFrames.find((frame) => frame.equipped);
  const owned = currentFrames.filter((frame) => frame.owned);
  const groups = FRAME_GROUP_ORDER.map((group) => ({
    group,
    items: currentFrames
      .filter((frame) => frame.group === group)
      .sort(
        (a, b) =>
          Number(b.equipped) - Number(a.equipped) ||
          Number(b.owned) - Number(a.owned) ||
          a.name.localeCompare(b.name, "pt-BR")
      ),
  })).filter((entry) => entry.items.length > 0);

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-silver/80">
            <Sparkles size={12} className="text-gold/70" /> Minhas molduras
          </h3>
          <div className="flex shrink-0 items-center gap-2">
            {studio && (
              <Link
                href="/admin/molduras"
                className="flex items-center gap-1 rounded-full border border-cyan-300/20 bg-cyan-400/[0.07] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-cyan-100/80 transition hover:border-cyan-300/40 hover:text-cyan-50"
              >
                <Wand2 size={10} /> Estúdio
              </Link>
            )}
            <span className="text-[10px] text-mist/40">
              {owned.length} de {currentFrames.length}
            </span>
          </div>
        </div>
        <p className="text-[10px] leading-relaxed text-mist/40">
          As molduras se organizam pela origem. Concessões de um fundador abrem as divisões exclusivas.
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-mist/35">
          Clique na moldura que está em uso para removê-la do perfil.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-white/[0.02] p-1">
          {[
            { key: "profile" as const, label: "Molduras de perfil", icon: Sparkles, count: profileFrames.length },
            { key: "cover" as const, label: "Molduras de capa", icon: ImageIcon, count: coverFrames.length },
          ].map((option) => {
            const Icon = option.icon;
            const active = tab === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setTab(option.key)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[10px] font-semibold transition",
                  active
                    ? "bg-violet-500/20 text-violet-100 shadow-[inset_0_0_0_1px_rgba(196,181,253,.22)]"
                    : "text-mist/50 hover:bg-white/[0.04] hover:text-silver"
                )}
              >
                <Icon size={11} /> {option.label}
                <span className={cn("text-[9px]", active ? "text-violet-200/70" : "text-mist/30")}>{option.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {currentFrames.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-[11px] text-mist/35">
          Nenhuma moldura disponível no momento.
        </p>
      ) : (
        <div className="space-y-5">
          {equippedFrame && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-violet-300/25 bg-violet-500/[0.08] px-3 py-2">
              <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-mist/70">
                <Check size={12} className="shrink-0 text-violet-200" />
                <span className="truncate">
                  Em uso: <span className="font-semibold text-silver">{equippedFrame.name}</span>
                </span>
              </span>
              <button
                type="button"
                onClick={() => remove(equippedFrame)}
                disabled={busy === equippedFrame.id}
                className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-mist/70 transition hover:border-rose-300/30 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-50"
              >
                {busy === equippedFrame.id ? <Loader2 size={11} className="animate-spin" /> : <X size={11} />}
                Remover
              </button>
            </div>
          )}
          {groups.map(({ group, items }) => {
            const meta = FRAME_GROUP_META[group];
            const Icon = GROUP_ICON[group];
            const groupOwned = items.filter((item) => item.owned).length;
            const expandKey = `${tab}:${group}`;
            const isExpanded = Boolean(expanded[expandKey]);
            const visibleItems = isExpanded ? items : items.slice(0, COLLAPSED_LIMIT);
            const hiddenCount = items.length - visibleItems.length;

            return (
              <section key={group} className="space-y-2">
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4 first:border-0 first:pt-0">
                  <h4 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-silver/85">
                    <Icon size={12} className={GROUP_ICON_CLASS[group]} /> {meta.label}
                  </h4>
                  <span className="shrink-0 text-[10px] text-mist/40">
                    {groupOwned} de {items.length}
                  </span>
                </div>
                <p className="text-[10px] leading-relaxed text-mist/40">{meta.description}</p>

                <div className={cn("grid gap-2", "grid-cols-2")}>
                  {visibleItems.map((frame) => (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => equip(frame)}
                      disabled={!frame.owned || busy === frame.id}
                      aria-pressed={frame.owned ? frame.equipped : undefined}
                      title={
                        frame.owned
                          ? frame.equipped
                            ? frame.kind === "cover"
                              ? "Remover moldura de capa"
                              : "Remover moldura"
                            : `Equipar “${frame.name}”`
                          : frame.lockLabel ?? "Bloqueada"
                      }
                      className={cn(
                        "group relative flex flex-col items-center rounded-xl border text-center transition",
                        frame.kind === "profile" ? "p-3" : "p-2.5",
                        frame.kind === "profile"
                          ? frame.image_url
                            ? "gap-5 pt-6"
                            : "gap-2"
                          : "gap-1.5",
                        frame.owned
                          ? frame.equipped
                            ? "border-violet-300/35 bg-violet-500/[0.09]"
                            : "border-white/[0.07] bg-white/[0.02] hover:border-violet-300/20 hover:bg-white/[0.04]"
                          : "cursor-default border-white/[0.04] bg-white/[0.01] opacity-60"
                      )}
                    >
                      {frame.kind === "profile" ? (
                        <Avatar
                          username={username}
                          src={avatarUrl}
                          frameClass={frame.css_class}
                          frameImage={frame.image_url}
                          position={framing}
                          size="lg"
                          still
                          className={frame.image_url ? "frame-inventory-avatar" : undefined}
                        />
                      ) : (
                        <CoverFramePreview
                          frame={frame}
                          coverUrl={coverUrl}
                          coverPosition={coverPosition}
                        />
                      )}

                      <span className={cn("text-[11px] font-medium", frame.owned ? "text-silver" : "text-mist/60")}>
                        {frame.name}
                      </span>
                      <span className="text-[9px] uppercase tracking-wider text-mist/35">{frame.category}</span>

                      {!frame.owned && typeof frame.progress === "number" && (
                        <span className="h-[3px] w-12 overflow-hidden rounded-full bg-white/[0.07]">
                          <span
                            className="block h-full rounded-full bg-violet-300/70"
                            style={{ width: `${Math.round(Math.min(1, Math.max(0, frame.progress)) * 100)}%` }}
                          />
                        </span>
                      )}

                      {!frame.owned && (
                        <span className="flex max-w-full items-center gap-1 text-[8px] leading-tight tracking-wide text-mist/45">
                          <Lock size={8} className="shrink-0" /> {frame.lockLabel ?? "Bloqueada"}
                        </span>
                      )}

                      {frame.owned && frame.equipped && (
                        <span className="absolute right-1.5 top-1.5 z-10 grid h-5 w-5 place-items-center rounded-full bg-violet-500 text-white">
                          <Check size={11} />
                        </span>
                      )}

                      {frame.owned && frame.equipped && (
                        <span className="text-[8px] uppercase tracking-wider text-violet-200/70">Clique para remover</span>
                      )}

                      {busy === frame.id && (
                        <span className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-[#070a14]/70">
                          <Loader2 size={16} className="animate-spin text-violet-200" />
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {items.length > COLLAPSED_LIMIT && (
                  <button
                    type="button"
                    onClick={() => setExpanded((current) => ({ ...current, [expandKey]: !current[expandKey] }))}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10px] font-medium text-mist/60 transition hover:border-violet-300/20 hover:bg-white/[0.04] hover:text-silver"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp size={12} /> Mostrar menos
                      </>
                    ) : (
                      <>
                        <ChevronDown size={12} /> Ver as outras {hiddenCount}
                      </>
                    )}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CoverFramePreview({
  frame,
  coverUrl,
  coverPosition,
}: {
  frame: InventoryFrame;
  coverUrl: string | null;
  coverPosition: number;
}) {
  return (
    <span className="relative block h-16 w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#0b1020]">
      {coverUrl ? (
        <span
          className="absolute inset-0 block bg-cover"
          style={{ backgroundImage: `url(${coverUrl})`, backgroundPosition: `center ${coverPosition}%` }}
        />
      ) : (
        <span className="absolute inset-0 block bg-gradient-to-br from-[#2a2154] via-[#111731] to-[#080d18]" />
      )}
      <span className="absolute inset-0 block bg-gradient-to-t from-[#080d18]/75 via-transparent to-transparent" />
      <span className={cn("cover-frame", frame.css_class)} aria-hidden />
    </span>
  );
}
