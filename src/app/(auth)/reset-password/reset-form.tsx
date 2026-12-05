"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";
import { buttonClass } from "@/components/ui/button";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await postJson("/api/auth/reset-password", { token, password, confirmPassword });
      toast.success("Senha alterada. Entre com sua nova senha.");
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível redefinir a senha.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="text-center">
        <h1 className="font-display text-2xl text-silver">Link inválido</h1>
        <p className="mt-3 text-sm text-mist/60">Este link de recuperação está incompleto ou expirou.</p>
        <Link href="/forgot-password" className={buttonClass("primary", "mt-6")}>Solicitar novo link</Link>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/70">Novo começo</p>
      <h1 className="font-display text-3xl font-semibold tracking-wide text-silver">Definir nova senha</h1>
      <p className="mt-2 text-sm text-mist/55">Ao confirmar, todas as sessões antigas serão encerradas.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="password" className="field-label">Nova senha</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35"><LockKeyhole size={16} /></span>
            <input id="password" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field px-10" minLength={8} required autoFocus />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label="Mostrar senha" className="absolute right-3 top-1/2 -translate-y-1/2 text-mist/40 hover:text-silver">
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="confirmPassword" className="field-label">Confirmar nova senha</label>
          <input id="confirmPassword" type={show ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="field" minLength={8} required />
        </div>
        {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs text-rose-200">{error}</div>}
        <button type="submit" disabled={loading} className={buttonClass("primary", "w-full py-3")}>
          {loading && <Loader2 size={16} className="animate-spin" />}
          {loading ? "Salvando..." : "Salvar nova senha"}
        </button>
      </form>
    </div>
  );
}
