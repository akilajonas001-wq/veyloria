"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { patchJson } from "@/lib/client";

const ROLES = [
  { value: "user", label: "Viajante" },
  { value: "moderator", label: "Moderação" },
  { value: "admin", label: "Administração" },
  { value: "platform_owner", label: "Dono da plataforma" },
];

export function RoleManager({ userId, username, role }: { userId: string; username: string; role: string }) {
  const router = useRouter();
  const [value, setValue] = useState(role);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await patchJson(`/api/admin/users/${userId}`, { action: "setRole", role: value });
      toast.success(`Cargo de #${username} atualizado.`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar o cargo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-[10px] leading-relaxed text-mist/40">
        Apenas o dono da plataforma pode conceder cargos de administração ou de dono.
      </p>
      <select value={value} onChange={(event) => setValue(event.target.value)} className="field text-xs" aria-label={`Cargo de ${username}`}>
        {ROLES.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <Button onClick={save} disabled={busy || value === role} className="w-full justify-center text-xs">
        {busy ? <Loader2 size={13} className="animate-spin" /> : value === "platform_owner" ? <Crown size={13} /> : <ShieldCheck size={13} />}
        {busy ? "Salvando..." : "Aplicar cargo"}
      </Button>
    </div>
  );
}
