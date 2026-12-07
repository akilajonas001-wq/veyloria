"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button, buttonClass } from "@/components/ui/button";
import { postJson } from "@/lib/client";

export function JoinRoomButton({ className, label = "Entrar em uma sala" }: { className?: string; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  async function join(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      const data = await postJson<{ roomId?: string; joined?: boolean; pending?: boolean }>("/api/rooms/join", { code: code.trim() });
      if (data.joined && data.roomId) {
        toast.success("Você entrou na sala.");
        router.push(`/rooms/${data.roomId}`);
        router.refresh();
      } else if (data.pending) {
        toast.success("Pedido de entrada enviado ao proprietário.");
        setOpen(false);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar.");
    } finally {
      setLoading(false);
    }
  }

  async function joinByLink() {
    const value = code.trim();
    const match = value.match(/\/rooms\/([0-9a-f-]{36})/i) || value.match(/\/invite\/([A-Za-z0-9_-]+)/);
    if (match) {
      setCode(match[1]);
      toast.info("Link detectado. Confirme para entrar.");
    } else {
      toast.info("Cole o ID da sala (VLR-...), o link de convite ou o código recebido.");
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className={className || buttonClass("secondary", "w-full py-4 text-sm")}>
        <KeyRound size={17} /> {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Entrar em uma sala"
        description="Use o ID público, o link de convite ou o código secreto recebido."
        size="md"
      >
        <form onSubmit={join} className="space-y-4">
          <div>
            <label htmlFor="room-code" className="field-label">ID, código ou link</label>
            <input
              id="room-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onPaste={joinByLink}
              className="field font-mono text-xs"
              placeholder="VLR-XXXXXXXX ou https://.../invite/..."
              autoFocus
              required
            />
            <p className="mt-2 text-[11px] leading-relaxed text-mist/65">
              Salas públicas com entrada aberta permitem acesso imediato. Salas privadas exigem convite válido.
            </p>
          </div>
          <Button type="submit" disabled={loading || !code.trim()} className="w-full">
            {loading ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />}
            {loading ? "Abrindo portal..." : "Entrar na sala"}
          </Button>
        </form>
      </Modal>
    </>
  );
}
