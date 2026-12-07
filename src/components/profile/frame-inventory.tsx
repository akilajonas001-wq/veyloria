"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Crown, Loader2, Lock, Shield, Sparkles } from "lucide-react";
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

export function FrameInventory({
  username,
  avatarUrl,
  framing,
  frames: initialFrames,
}: {
  username: string;
  avatarUrl: string | null;
  framing: { x: number; y: number; zoom: number };
  frames: InventoryFrame[];
}) {
  const router = useRouter();
  const [frames, setFrames] = useState(initialFrames);
  const [busy, setBusy] = useState<string | null>(null);

  async function equip(frame: InventoryFrame) {
    setBusy(frame.id);
    try {
      if (frame.equipped) {
        await postJson("/api/frames", { action: "unequip" });
        setFrames((current) => current.map((item) => ({ ...item, equipped: false })));
        toast.success("Moldura removida.");
      } else {
        await postJson("/api/frames", { action: "equip", frameId: frame.id });
        setFrames((current) => current.map((item) => ({ ...item, equipped: item.id === frame.id })));
        toast.success(`Moldura “${frame.name}” equipada.`);
      }
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar a moldura.");
    } finally {
      setBusy(null);
    }
  }

  const owned = frames.filter((frame) => frame.owned);
  const groups = FRAME_GROUP_ORDER.map((group) => ({
    group,
    items: frames
      .filter((frame) => frame.group === group)
      .sort(
        (a, b) =>
          Number(b.equipped) - Number(a.equipped) ||
          Number(b.owned) - Number(a.owned) ||
          a.name.localeCompare(b.name, "pt-BR")
      ),
  })).filter((entry) => entry.items.length > 0);

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-silver/80">
            <Sparkles size={12} className="text-gold/70" /> Minhas molduras
          </h3>
          <span className="shrink-0 text-[10px] text-mist/40">
            {owned.length} de {frames.length}
          </span>
        </div>
        <p className="text-[10px] leading-relaxed text-mist/40">
          As molduras se organizam pela origem. Concessões de um fundador abrem as divisões exclusivas.
        </p>
      </div>

      {frames.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-[11px] text-mist/35">
          Nenhuma moldura disponível no momento.
        </p>
      ) : (
        <div className="space-y-5">
          {groups.map(({ group, items }) => {
            const meta = FRAME_GROUP_META[group];
            const Icon = GROUP_ICON[group];
            const groupOwned = items.filter((item) => item.owned).length;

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

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {items.map((frame) => (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => equip(frame)}
                      disabled={!frame.owned || busy === frame.id}
                      title={
                        frame.owned
                          ? frame.equipped
                            ? "Remover moldura"
                            : `Equipar “${frame.name}”`
                          : frame.lockLabel ?? "Bloqueada"
                      }
                      className={cn(
                        "group relative flex flex-col items-center rounded-xl border p-3 text-center transition",
                        frame.image_url ? "gap-5 pt-6" : "gap-2",
                        frame.owned
                          ? frame.equipped
                            ? "border-violet-300/35 bg-violet-500/[0.09]"
                            : "border-white/[0.07] bg-white/[0.02] hover:border-violet-300/20 hover:bg-white/[0.04]"
                          : "cursor-default border-white/[0.04] bg-white/[0.01] opacity-60"
                      )}
                    >
                      <Avatar
                        username={username}
                        src={avatarUrl}
                        frameClass={frame.css_class}
                        frameImage={frame.image_url}
                        position={framing}
                        size="lg"
                      />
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
                        <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-violet-500 text-white">
                          <Check size={11} />
                        </span>
                      )}

                      {busy === frame.id && (
                        <span className="absolute inset-0 grid place-items-center rounded-xl bg-[#070a14]/70">
                          <Loader2 size={16} className="animate-spin text-violet-200" />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
