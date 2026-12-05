"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Flag, Loader2, MessageCircle, ShieldBan, UserCheck, UserMinus, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ReportDialog } from "@/components/report-dialog";
import { postJson } from "@/lib/client";
import { cn } from "@/lib/utils";

type Relation = {
  friend: boolean;
  pendingSent: boolean;
  pendingReceived: boolean;
  friendshipId: string | null;
  blocked: boolean;
};

export function ProfileActions({
  targetId,
  targetUsername,
  relation: initialRelation,
  className,
}: {
  targetId: string;
  targetUsername: string;
  relation: Relation;
  className?: string;
}) {
  const router = useRouter();
  const [relation, setRelation] = useState(initialRelation);
  const [loading, setLoading] = useState<string | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  async function act(key: string, fn: () => Promise<unknown>, success: string) {
    setLoading(key);
    try {
      await fn();
      toast.success(success);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
    } finally {
      setLoading(null);
    }
  }

  async function message() {
    setLoading("message");
    try {
      const data = await postJson<{ conversationId: string }>("/api/conversations", { mode: "dm", userId: targetId });
      router.push(`/messages/${data.conversationId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível abrir a conversa.");
      setLoading(null);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {relation.blocked ? (
        <Button variant="secondary" onClick={() => act("block", () => postJson("/api/friends", { action: "unblock", targetId }), "Usuário desbloqueado.")} disabled={!!loading}>
          {loading === "block" ? <Loader2 size={14} className="animate-spin" /> : <ShieldBan size={14} />} Desbloquear
        </Button>
      ) : (
        <>
          {relation.friend ? (
            <>
              <Button variant="secondary" onClick={message} disabled={!!loading}>
                {loading === "message" ? <Loader2 size={15} className="animate-spin" /> : <MessageCircle size={15} />} Mensagem
              </Button>
              <Button variant="ghost" onClick={() => setRemoveOpen(true)} disabled={!!loading}>
                <UserMinus size={15} /> Remover amizade
              </Button>
            </>
          ) : relation.pendingReceived && relation.friendshipId ? (
            <>
              <Button onClick={() => act("accept", () => postJson("/api/friends", { action: "respond", friendshipId: relation.friendshipId, accept: true }), "Agora vocês são amigos.")} disabled={!!loading}>
                {loading === "accept" ? <Loader2 size={15} className="animate-spin" /> : <UserCheck size={15} />} Aceitar amizade
              </Button>
              <Button variant="ghost" onClick={() => act("decline", () => postJson("/api/friends", { action: "respond", friendshipId: relation.friendshipId, accept: false }), "Solicitação recusada.")} disabled={!!loading}>
                <X size={15} /> Recusar
              </Button>
            </>
          ) : relation.pendingSent ? (
            <Button variant="secondary" onClick={() => act("cancel", () => postJson("/api/friends", { action: "remove", targetId }), "Solicitação cancelada.")} disabled={!!loading}>
              {loading === "cancel" ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />} Cancelar solicitação
            </Button>
          ) : (
            <Button onClick={() => act("request", () => postJson("/api/friends", { action: "request", targetId }), "Solicitação de amizade enviada.")} disabled={!!loading}>
              {loading === "request" ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />} Adicionar amigo
            </Button>
          )}
          {!relation.friend && (
            <Button variant="secondary" onClick={message} disabled={!!loading}>
              {loading === "message" ? <Loader2 size={15} className="animate-spin" /> : <MessageCircle size={15} />} Conversar
            </Button>
          )}
          <Button variant="ghost" onClick={() => setBlockOpen(true)} disabled={!!loading} aria-label="Bloquear usuário">
            <ShieldBan size={15} />
          </Button>
        </>
      )}
      <Button variant="ghost" onClick={() => setReportOpen(true)} aria-label="Denunciar usuário">
        <Flag size={14} />
      </Button>

      <ConfirmDialog
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        title="Bloquear usuário"
        description={`#${targetUsername} não poderá enviar mensagens, solicitações, convites ou interagir com você.`}
        confirmLabel="Bloquear"
        danger
        loading={loading === "block"}
        onConfirm={() => act("block", () => postJson("/api/friends", { action: "block", targetId }), "Usuário bloqueado.").then(() => { setBlockOpen(false); setRelation((r) => ({ ...r, blocked: true, friend: false })); })}
      />
      <ConfirmDialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title="Remover amizade"
        description={`Você e #${targetUsername} deixarão de ser amigos. O histórico de conversas permanece.`}
        confirmLabel="Remover"
        danger
        loading={loading === "remove"}
        onConfirm={() => act("remove", () => postJson("/api/friends", { action: "remove", targetId }), "Amizade removida.").then(() => { setRemoveOpen(false); setRelation((r) => ({ ...r, friend: false })); })}
      />
      <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} targetType="user" targetId={targetId} targetLabel={`#${targetUsername}`} />
    </div>
  );
}
