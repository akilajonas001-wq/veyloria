"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Globe2, Loader2, LockKeyhole, LogIn, Users } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";
import { RoomCover } from "@/components/rooms/room-card";
import { cn, formatDate } from "@/lib/utils";

export function RoomPreview({
  room,
  banned,
  pending,
}: {
  room: {
    id: string;
    public_id: string;
    name: string;
    description: string;
    cover_url: string | null;
    is_private: boolean;
    join_policy: string;
    member_count: number;
    owner_username: string;
    created_at: string;
  };
  banned: boolean;
  pending: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function join() {
    setBusy(true);
    try {
      const data = await postJson<{ joined?: boolean; pending?: boolean; roomId?: string }>("/api/rooms/join", { code: room.public_id });
      if (data.joined && data.roomId) {
        toast.success("Você entrou na sala.");
        router.push(`/rooms/${data.roomId}`);
        router.refresh();
      } else {
        toast.success("Pedido de entrada enviado ao proprietário.");
        router.refresh();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar na sala.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0a0e1b]">
        <RoomCover room={room} className="h-48 w-full sm:h-64" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">{room.name}</h1>
            <span className={cn("chip !gap-1 !px-2 !py-0.5 !text-[11px]", room.join_policy === "request" ? "text-amber-200/70" : "text-emerald-200/70")}>
              {room.join_policy === "request" ? <LockKeyhole size={8} /> : <Globe2 size={8} />}
              {room.join_policy === "request" ? "Aprovação" : room.is_private ? "Privada" : "Aberta"}
            </span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-mist/80">{room.description || "Uma história ainda sem palavras. Entre e comece."}</p>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-mist/70">
            <span className="flex items-center gap-1.5"><Users size={13} /> {room.member_count} viajante{room.member_count === 1 ? "" : "s"}</span>
            <span>por #{room.owner_username}</span>
            <span>desde {formatDate(room.created_at)}</span>
          </div>

          <div className="mt-7 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5">
            {banned ? (
              <p className="text-sm text-rose-300/80">Você está banido desta sala e não pode entrar no momento.</p>
            ) : pending ? (
              <p className="text-sm text-amber-200/70">Seu pedido de entrada está aguardando resposta do proprietário.</p>
            ) : (
              <>
                <p className="text-[12px] leading-relaxed text-mist/70">
                  {room.is_private
                    ? "Esta sala é privada. Você precisa de um convite válido para participar."
                    : room.join_policy === "request"
                      ? "A entrada nesta sala depende da aprovação do proprietário. Envie seu pedido abaixo."
                      : "Esta sala está aberta a novos viajantes. Entre e apresente-se."}
                </p>
                <button
                  onClick={join}
                  disabled={busy || room.is_private}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-violet-300/25 bg-violet-500/15 px-5 py-2.5 text-sm font-semibold text-violet-100 transition hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : room.is_private ? <LockKeyhole size={15} /> : <LogIn size={15} />}
                  {busy ? "Abrindo portal..." : room.is_private ? "Somente por convite" : room.join_policy === "request" ? "Solicitar entrada" : "Entrar na sala"}
                  {!busy && !room.is_private && <ArrowRight size={15} />}
                </button>
              </>
            )}
            <p className="mt-3 text-[11px] text-mist/80">
              Tem um código? <Link href="/explore" className="text-violet-300/70 hover:text-violet-200">Use a entrada por convite</Link>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
