"use client";

import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/client";

const REASONS = [
  "Assédio ou intimidação",
  "Discurso de ódio",
  "Conteúdo sexual ou impróprio",
  "Spam ou propaganda",
  "Fraude ou golpe",
  "Exposição de dados pessoais",
  "Menor de idade em risco",
  "Outro",
];

export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: {
  open: boolean;
  onClose: () => void;
  targetType: "user" | "room" | "room_message" | "comment" | "private_message";
  targetId: string;
  targetLabel?: string;
}) {
  const [reason, setReason] = useState(REASONS[0]);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      await postJson("/api/reports", { targetType, targetId, reason, description });
      toast.success("Denúncia registrada. A equipe irá analisar.");
      setDescription("");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível denunciar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Denunciar" description={targetLabel ? `Referente a ${targetLabel}.` : "Ajude a manter Veyloria seguro."} size="md">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="field-label" htmlFor="report-reason">Motivo</label>
          <select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="field">
            {REASONS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="report-description">Descrição</label>
          <textarea
            id="report-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="field min-h-28 resize-y"
            minLength={10}
            maxLength={2000}
            placeholder="Explique o que aconteceu com o máximo de contexto possível..."
            required
          />
        </div>
        <p className="flex items-start gap-2 text-[10px] leading-relaxed text-mist/35">
          <Flag size={12} className="mt-0.5 shrink-0" />
          Denúncias falsas ou repetitivas podem ser limitadas. O conteúdo original não é apagado automaticamente.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="danger" disabled={loading}>
            {loading && <Loader2 size={14} className="animate-spin" />}
            {loading ? "Enviando..." : "Enviar denúncia"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
