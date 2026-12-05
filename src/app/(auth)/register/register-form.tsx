"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, Loader2, LockKeyhole, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";
import { buttonClass } from "@/components/ui/button";

const rules = [
  { test: (v: string) => v.length >= 8, label: "8+ caracteres" },
  { test: (v: string) => /[A-Z]/.test(v) && /[a-z]/.test(v), label: "maiúscula e minúscula" },
  { test: (v: string) => /\d/.test(v), label: "um número" },
];

export function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirmPassword: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const passed = useMemo(() => rules.filter((rule) => rule.test(form.password)).length, [form.password]);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (form.password !== form.confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    try {
      await postJson("/api/auth/register", form);
      toast.success("Seu nome foi registrado. Bem-vindo a Veyloria.");
      router.push("/home");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a conta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/70">O primeiro capítulo</p>
      <h1 className="font-display text-3xl font-semibold tracking-wide text-silver">Criar sua conta</h1>
      <p className="mt-2 text-sm text-mist/55">Um nome, uma história. Você pode mudar o resto depois.</p>

      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        <div>
          <label htmlFor="username" className="field-label">Nome de usuário</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35"><User size={16} /></span>
            <input
              id="username"
              value={form.username}
              onChange={(e) => update("username", e.target.value.replace(/\s/g, ""))}
              className="field pl-10"
              placeholder="ex.: Corvus_Nocturne"
              minLength={3}
              maxLength={24}
              pattern="[A-Za-z0-9_]+"
              autoComplete="username"
              required
              autoFocus
            />
          </div>
          <p className="mt-1.5 text-[10px] text-mist/35">3–24 caracteres. Letras, números e _.</p>
        </div>

        <div>
          <label htmlFor="email" className="field-label">E-mail</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35"><Mail size={16} /></span>
            <input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              className="field pl-10"
              placeholder="voce@email.com"
              autoComplete="email"
              required
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="field-label">Senha</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35"><LockKeyhole size={16} /></span>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              className="field px-10"
              placeholder="Crie uma senha forte"
              autoComplete="new-password"
              minLength={8}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-mist/40 hover:text-silver"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {rules.map((rule) => {
              const ok = rule.test(form.password);
              return (
                <span key={rule.label} className={`flex items-center gap-1 text-[10px] ${ok ? "text-emerald-300/80" : "text-mist/35"}`}>
                  <Check size={10} /> {rule.label}
                </span>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1">
            {[0, 1, 2].map((index) => (
              <span key={index} className={`h-0.5 flex-1 rounded-full ${passed > index ? "bg-violet-400/80" : "bg-white/[0.07]"}`} />
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="field-label">Confirmar senha</label>
          <input
            id="confirmPassword"
            type={showPassword ? "text" : "password"}
            value={form.confirmPassword}
            onChange={(e) => update("confirmPassword", e.target.value)}
            className="field"
            placeholder="Repita a senha"
            autoComplete="new-password"
            required
          />
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
            {error}
          </div>
        )}

        <button type="submit" disabled={loading} className={buttonClass("primary", "w-full py-3")}>
          {loading ? <Loader2 size={16} className="animate-spin" /> : null}
          {loading ? "Tecendo seu destino..." : "Criar meu personagem"}
        </button>

        <p className="text-center text-[10px] leading-relaxed text-mist/30">
          Ao criar sua conta, você concorda com a convivência respeitosa deste universo.
        </p>
      </form>

      <p className="mt-6 text-center text-sm text-mist/55">
        Já possui um nome? <Link href="/login" className="font-medium text-violet-300 hover:text-violet-200">Entrar</Link>
      </p>
    </div>
  );
}
