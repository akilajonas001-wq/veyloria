"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LockKeyhole, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";
import { buttonClass } from "@/components/ui/button";

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await postJson("/api/auth/login", { identifier, password, remember });
      toast.success("Bem-vindo de volta.");
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/70">Retornar ao universo</p>
      <h1 className="font-display text-3xl font-semibold tracking-wide text-silver">Entrar em Veyloria</h1>
      <p className="mt-2 text-sm text-mist/55">Use seu e-mail ou nome de usuário para continuar.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <div>
          <label htmlFor="identifier" className="field-label">E-mail ou nome de usuário</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35">
              {identifier.includes("@") ? <Mail size={16} /> : <User size={16} />}
            </span>
            <input
              id="identifier"
              name="identifier"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="field pl-10"
              placeholder="seu_nome ou voce@email.com"
              required
              autoFocus
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="field-label">Senha</label>
            <Link href="/forgot-password" className="mb-2 text-[11px] text-violet-300/80 hover:text-violet-200">Esqueci a senha</Link>
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35"><LockKeyhole size={16} /></span>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field px-10"
              placeholder="Sua senha"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-mist/40 transition hover:text-silver"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-xs text-mist/60">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 rounded border-white/15 bg-white/5 accent-violet-500"
          />
          Manter conectado por 30 dias
        </label>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
            {error}
          </div>
        )}

        <button type="submit" disabled={loading} className={buttonClass("primary", "w-full py-3")}>
          {loading ? <Loader2 size={16} className="animate-spin" /> : null}
          {loading ? "Abrindo o portal..." : "Entrar"}
        </button>
      </form>

      <div className="my-6 flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-mist/25">
        <span className="h-px flex-1 bg-white/[0.07]" /> ou <span className="h-px flex-1 bg-white/[0.07]" />
      </div>

      <p className="text-center text-sm text-mist/55">
        Ainda não tem um nome neste universo?{" "}
        <Link href="/register" className="font-medium text-violet-300 hover:text-violet-200">Criar conta</Link>
      </p>
    </div>
  );
}
