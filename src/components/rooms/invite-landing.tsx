"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, LogIn, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";
import { RoomCover } from "@/components/rooms/room-card";
import { Button, buttonClass } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";

export type InviteRoom = {
  name: string;
  description: string;
  cover_url: string | null;
  member_count: number;
  owner_username: string;
  is_private: boolean;
  join_policy: string;
  created_at: string;
};

export function InviteLanding({
  room,
  code,
  banned,
  pending,
}: {
  room: InviteRoom;
  code: string;
  banned: boolean;
  pending: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function join() {
    setBusy(true);
    try {
      const data = await postJson<{ joined?: boolean; pending?: boolean; roomId?: string }>("/api/rooms/join", { code });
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
      <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0a0e1b] shadow-[0_40px_120px_-50px_rgba(0,0,0,1)]">
        <RoomCover room={room} className="h-48 w-full sm:h-64" />
        <div className="p-6 sm:p-8">
          <p className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.05] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-200/70">
            <ArrowRight size={10} /> Convite de sala
          </p>
          <h1 className="mt-3 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">{room.name}</h1>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-mist/80">
            {room.description || "Uma história ainda sem palavras. Entre e comece."}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-mist/70">
            <span>{room.member_count} viajante{room.member_count === 1 ? "" : "s"}</span>
            <span>por #{room.owner_username}</span>
            <span>desde {formatDate(room.created_at)}</span>
          </div>

          <div className="mt-7 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5">
            {banned ? (
              <p className="flex items-start gap-2 text-sm text-rose-300/80">
                <ShieldAlert size={17} className="mt-0.5 shrink-0" />
                Você está banido desta sala e não pode entrar no momento.
              </p>
            ) : pending ? (
              <p className="text-sm text-amber-200/70">
                Seu pedido de entrada está aguardando resposta do proprietário. Você será avisado quando houver uma decisão.
              </p>
            ) : (
              <>
                <p className="text-[12px] leading-relaxed text-mist/70">
                  {room.is_private
                    ? "Este link concede acesso a uma sala privada. Ao entrar, você passará a ver o chat e os membros."
                    : room.join_policy === "request"
                      ? "A entrada nesta sala depende da aprovação do proprietário. Envie seu pedido abaixo."
                      : "Este convite abre as portas da sala. Entre e apresente seu personagem."}
                </p>
                <Button onClick={join} disabled={busy} className="mt-4">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
                  {busy ? "Abrindo portal..." : room.join_policy === "request" ? "Solicitar entrada" : "Entrar na sala"}
                  {!busy && <ArrowRight size={15} />}
                </Button>
              </>
            )}
            <p className="mt-3 text-[11px] text-mist/80">
              Código do convite: <span className="font-mono text-mist/70">{code}</span>
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/explore" className={buttonClass("ghost", "text-xs")}>Explorar outras salas</Link>
            <Link href="/home" className={buttonClass("ghost", "text-xs")}>Voltar ao início</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
