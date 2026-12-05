import Link from "next/link";
import { Sparkles, ShieldCheck, MessagesSquare, BookMarked } from "lucide-react";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen lg:grid lg:grid-cols-[1.05fr_.95fr]">
      <div className="relative hidden overflow-hidden border-r border-white/[0.06] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div className="hero-constellation absolute inset-0 opacity-50" />
        <div className="absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-violet-600/10 blur-3xl" />
        <Link href="/" className="relative z-10"><Logo /></Link>

        <div className="relative z-10 max-w-lg">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-violet-200/80">
            <Sparkles size={12} className="text-gold" /> O portal está aberto
          </div>
          <h2 className="font-display text-4xl font-semibold leading-tight tracking-wide text-silver xl:text-5xl">
            Toda grande história começa com <span className="text-aurora">um nome.</span>
          </h2>
          <p className="mt-5 max-w-md text-sm leading-7 text-mist/65">
            Entre em um universo onde seus personagens têm identidade, seus aliados têm rosto e cada sessão deixa memória.
          </p>

          <div className="mt-10 space-y-4">
            {[
              { icon: ShieldCheck, text: "Sua conta e suas histórias protegidas" },
              { icon: MessagesSquare, text: "Salas e conversas em tempo real" },
              { icon: BookMarked, text: "Fichas, títulos e legado permanentes" },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 text-[13px] text-mist/65">
                <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-violet-300/80">
                  <Icon size={15} />
                </span>
                {text}
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-[10px] uppercase tracking-[0.28em] text-mist/25">Crônicas de Veyloria</p>
      </div>

      <div className="relative flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-5 lg:hidden">
          <Link href="/"><Logo /></Link>
          <Link href="/" className="text-xs text-mist/60 transition hover:text-silver">Voltar</Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-10">
          <div className="w-full max-w-[420px] animate-fadeUp">{children}</div>
        </div>
      </div>
    </div>
  );
}
