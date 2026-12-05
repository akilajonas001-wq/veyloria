"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { postJson } from "@/lib/client";
import { cn } from "@/lib/utils";

export type InventoryFrame = {
  id: string;
  name: string;
  category: string;
  description: string | null;
  css_class: string | null;
  image_url: string | null;
  owned: boolean;
  equipped: boolean;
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
  const locked = frames.filter((frame) => !frame.owned);

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/50">
            <Sparkles size={12} className="text-gold/70" /> Suas molduras
          </h3>
          <span className="text-[10px] text-mist/30">{owned.length} de {frames.length}</span>
        </div>
        <p className="mb-3 text-[9px] leading-relaxed text-mist/30">Todas as molduras são gratuitas e podem ser equipadas a qualquer momento.</p>
        {owned.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-[11px] text-mist/35">
            Nenhuma moldura disponível no momento.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {owned.map((frame) => (
              <button
                key={frame.id}
                onClick={() => equip(frame)}
                disabled={busy === frame.id}
                className={cn(
                  "group relative flex flex-col items-center rounded-xl border p-3 text-center transition",
                  frame.image_url ? "gap-5 pt-6" : "gap-2",
                  frame.equipped ? "border-violet-300/35 bg-violet-500/[0.09]" : "border-white/[0.07] bg-white/[0.02] hover:border-violet-300/20 hover:bg-white/[0.04]"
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
                <span className="text-[11px] font-medium text-silver">{frame.name}</span>
                <span className="text-[9px] uppercase tracking-wider text-mist/30">{frame.category}</span>
                {frame.equipped && (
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
        )}
      </div>

      {locked.length > 0 && (
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/35">Colecionáveis bloqueados</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {locked.map((frame) => (
              <div key={frame.id} className={cn("flex flex-col items-center rounded-xl border border-white/[0.04] bg-white/[0.01] p-3 opacity-55", frame.image_url ? "gap-4 pt-5" : "gap-1.5")}>
                <Avatar username={username} src={avatarUrl} frameClass={frame.css_class} frameImage={frame.image_url} position={framing} size="md" />
                <span className="text-[10px] text-mist/60">{frame.name}</span>
                <span className="text-[8px] uppercase tracking-wider text-mist/25">Bloqueada</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
