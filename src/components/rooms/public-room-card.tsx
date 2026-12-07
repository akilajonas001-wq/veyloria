"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Globe2, Loader2, LockKeyhole, Users } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";
import { RoomCover } from "@/components/rooms/room-card";
import { cn, formatDate } from "@/lib/utils";
import type { RoomSummary } from "@/types";

export function PublicRoomCard({ room }: { room: RoomSummary }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const isMember = Boolean(room.role);

  async function join() {
    if (isMember) {
      router.push(`/rooms/${room.id}`);
      return;
    }
    setLoading(true);
    try {
      const data = await postJson<{ joined?: boolean; pending?: boolean; roomId?: string }>("/api/rooms/join", { code: room.public_id });
      if (data.joined && data.roomId) {
        toast.success("Você entrou na sala.");
        router.push(`/rooms/${data.roomId}`);
      } else {
        toast.success("Pedido enviado. Aguarde a resposta do proprietário.");
        router.refresh();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <article className="group overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0b0f1d]/80 transition duration-300 hover:-translate-y-0.5 hover:border-violet-300/20 hover:shadow-[0_20px_50px_-25px_rgba(0,0,0,.95)]">
      <RoomCover room={room} className="h-32 w-full" />
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 font-display text-base font-semibold text-silver">{room.name}</h3>
          <span className={cn("chip shrink-0 !gap-1 !px-2 !py-0.5 !text-[11px]", room.join_policy === "request" ? "text-amber-200/70" : "text-emerald-200/70")}>
            {room.join_policy === "request" ? <LockKeyhole size={8} /> : <Globe2 size={8} />}
            {room.join_policy === "request" ? "Aprovação" : "Aberta"}
          </span>
        </div>
        <p className="mt-1 line-clamp-2 min-h-8 text-[11px] leading-4 text-mist/75">{room.description || "Uma nova história aguarda."}</p>
        <div className="mt-3 flex items-center gap-3 text-[11px] text-mist/70">
          <span className="flex items-center gap-1"><Users size={11} /> {room.member_count}</span>
          <span className="truncate">por #{room.owner_username}</span>
          <span className="ml-auto shrink-0">{formatDate(room.created_at)}</span>
        </div>
        <button
          onClick={join}
          disabled={loading}
          className={cn(
            "mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition",
            isMember
              ? "border-violet-300/20 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20"
              : "border-white/10 bg-white/[0.035] text-silver hover:border-violet-300/25 hover:bg-white/[0.06]"
          )}
        >
          {loading ? <Loader2 size={13} className="animate-spin" /> : null}
          {loading ? "Abrindo..." : isMember ? "Continuar história" : room.join_policy === "request" ? "Solicitar entrada" : "Entrar na sala"}
          {!loading && <ArrowRight size={13} />}
        </button>
      </div>
    </article>
  );
}
