"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Mail } from "lucide-react";
import { postJson } from "@/lib/client";
import { buttonClass } from "@/components/ui/button";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [devLink, setDevLink] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await postJson<{ message: string; devResetUrl?: string }>("/api/auth/forgot-password", { email });
      setMessage(data.message);
      setDevLink(data.devResetUrl || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível solicitar a recuperação.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/70">Recuperar acesso</p>
      <h1 className="font-display text-3xl font-semibold tracking-wide text-silver">Esqueceu a senha?</h1>
      <p className="mt-2 text-sm leading-relaxed text-mist/55">Informe o e-mail da conta. Enviaremos um link seguro e temporário.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <div>
          <label htmlFor="email" className="field-label">E-mail da conta</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35"><Mail size={16} /></span>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field pl-10" placeholder="voce@email.com" required autoFocus />
          </div>
        </div>

        {message && (
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] px-3.5 py-3 text-xs leading-relaxed text-emerald-100/90">
            {message}
            {devLink && (
              <div className="mt-3 border-t border-emerald-300/10 pt-3">
                <p className="mb-1 text-[10px] uppercase tracking-wider text-emerald-200/60">Modo local — link de recuperação</p>
                <Link href={devLink} className="break-all text-emerald-200 underline underline-offset-2">{devLink}</Link>
              </div>
            )}
          </div>
        )}
        {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs text-rose-200">{error}</div>}

        <button type="submit" disabled={loading} className={buttonClass("primary", "w-full py-3")}>
          {loading && <Loader2 size={16} className="animate-spin" />}
          {loading ? "Buscando..." : "Enviar instruções"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-mist/55">
        Lembrou? <Link href="/login" className="font-medium text-violet-300 hover:text-violet-200">Voltar ao login</Link>
      </p>
    </div>
  );
}
