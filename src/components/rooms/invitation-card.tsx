"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";

export function InvitationCard({
  invitationId,
  roomName,
  coverUrl,
  inviter,
}: {
  invitationId: string;
  roomName: string;
  coverUrl?: string | null;
  inviter: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<"accept" | "decline" | null>(null);

  async function respond(action: "accept" | "decline") {
    setLoading(action);
    try {
      await postJson("/api/rooms/invitations", { action, invitationId });
      toast.success(action === "accept" ? "Convite aceito. Bem-vindo à sala." : "Convite recusado.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível responder.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-amber-300/10 bg-amber-400/[0.035] p-3">
      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-violet-500/10">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={coverUrl} alt="" className="h-full w-full object-cover" />
        ) : <span className="grid h-full place-items-center font-display text-sm text-violet-200/60">{roomName.slice(0, 1)}</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-silver">{roomName}</p>
        <p className="truncate text-[11px] text-mist/75">Convite de #{inviter}</p>
      </div>
      <div className="flex gap-1">
        <button onClick={() => respond("accept")} disabled={!!loading} aria-label="Aceitar convite" className="grid h-7 w-7 place-items-center rounded-full bg-emerald-500/15 text-emerald-300 transition hover:bg-emerald-500/25">
          {loading === "accept" ? <Loader2 size={12} className="animate-spin" /> : <Check size={13} />}
        </button>
        <button onClick={() => respond("decline")} disabled={!!loading} aria-label="Recusar convite" className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.05] text-mist transition hover:bg-rose-500/15 hover:text-rose-300">
          {loading === "decline" ? <Loader2 size={12} className="animate-spin" /> : <X size={13} />}
        </button>
      </div>
    </div>
  );
}
