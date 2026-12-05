"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/client";
import { FRAME_ACCESS_LABEL, parseFrameAccess } from "@/lib/frames";

export type GrantableFrame = {
  id: string;
  name: string;
  category: string;
  css_class: string | null;
  image_url: string | null;
  access: string;
  granted: boolean;
  owned: boolean;
};

export function FrameGrants({
  targetId,
  targetUsername,
  avatarUrl,
  framing,
  frames: initialFrames,
}: {
  targetId: string;
  targetUsername: string;
  avatarUrl: string | null;
  framing: { x: number; y: number; zoom: number };
  frames: GrantableFrame[];
}) {
  const router = useRouter();
  const [frames, setFrames] = useState(initialFrames);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(frame: GrantableFrame) {
    setBusy(frame.id);
    try {
      if (frame.granted) {
        await postJson("/api/frames", { action: "revoke", userId: targetId, frameId: frame.id });
        toast.success(`“${frame.name}” removida de #${targetUsername}.`);
      } else {
        await postJson("/api/frames", { action: "grant", frameId: frame.id, targetUserId: targetId });
        toast.success(`“${frame.name}” concedida a #${targetUsername}.`);
      }
      setFrames((current) => current.map((item) => (item.id === frame.id ? { ...item, granted: !item.granted } : item)));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar a moldura.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="soft-panel p-5">
      <h2 className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold/60">
        <Crown size={12} /> Molduras exclusivas
      </h2>
      <p className="mb-3 text-[9px] leading-relaxed text-mist/35">
        Como fundador, você pode conceder ou remover as molduras exclusivas deste viajante.
      </p>
      <div className="space-y-1.5">
        {frames.map((frame) => (
          <div
            key={frame.id}
            className="flex items-center gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.015] px-2.5 py-2"
          >
            <Avatar
              username={targetUsername}
              src={avatarUrl}
              frameClass={frame.css_class}
              frameImage={frame.image_url}
              position={framing}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-medium text-silver">{frame.name}</p>
              <p className="text-[8px] uppercase tracking-[0.14em] text-mist/30">
                {FRAME_ACCESS_LABEL[parseFrameAccess(frame.access)]}
                {frame.granted ? " · na coleção" : frame.owned ? " · pelo cargo" : ""}
              </p>
            </div>
            {frame.owned && !frame.granted ? (
              <span className="shrink-0 rounded-lg border border-white/[0.06] px-2 py-1 text-[9px] uppercase tracking-wider text-mist/35">
                Já possui
              </span>
            ) : (
              <Button
                variant={frame.granted ? "ghost" : "secondary"}
                onClick={() => toggle(frame)}
                disabled={busy === frame.id}
                className="shrink-0 !px-2.5 !py-1.5 !text-[10px]"
              >
                {busy === frame.id ? <Loader2 size={12} className="animate-spin" /> : frame.granted ? "Remover" : "Conceder"}
              </Button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
