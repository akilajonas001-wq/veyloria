import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Crown,
  Feather,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { buttonClass } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const features = [
  {
    icon: Feather,
    title: "Identidades vivas",
    text: "Perfis com capa, títulos animados, molduras e biografias. Seu personagem tem um lugar só dele.",
  },
  {
    icon: Swords,
    title: "Salas de interpretação",
    text: "Crie mundos públicos ou privados, reúna jogadores e escreva em tempo real.",
  },
  {
    icon: Users,
    title: "Círculos de aliados",
    text: "Amizades, chats privados e grupos para combinar cada capítulo da história.",
  },
  {
    icon: Crown,
    title: "Conquistas e legado",
    text: "Títulos exclusivos, fichas por sala e um inventário de molduras para construir sua lenda.",
  },
];

export default async function LandingPage() {
  const user = await getCurrentUser();

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="hero-constellation absolute inset-0 -z-10 opacity-60" />

      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:py-7">
        <Logo />
        <nav className="hidden items-center gap-7 text-xs font-medium tracking-wide text-mist/70 md:flex">
          <a href="#universo" className="transition hover:text-silver">O universo</a>
          <a href="#recursos" className="transition hover:text-silver">Recursos</a>
          <a href="#comecar" className="transition hover:text-silver">Como começar</a>
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <Link href="/home" className={buttonClass("primary", "px-4 py-2 text-xs sm:px-5 sm:text-sm")}>
              Entrar na plataforma <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonClass("ghost", "hidden px-3 text-xs sm:inline-flex sm:text-sm")}>
                Entrar
              </Link>
              <Link href="/register" className={buttonClass("primary", "px-4 py-2 text-xs sm:px-5 sm:text-sm")}>
                Criar conta
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="relative mx-auto grid min-h-[calc(100vh-100px)] max-w-7xl items-center gap-10 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.08fr_.92fr] lg:gap-4 lg:pt-4">
          <div className="relative z-10 animate-fadeUp">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.06] px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-200/80">
              <Sparkles size={12} className="text-gold" />
              O portal está aberto
            </div>

            <p className="mb-2 font-accent text-2xl italic tracking-wide text-violet-200/70 sm:text-3xl">
              Um universo de histórias
            </p>
            <h1 className="font-display text-[52px] font-semibold leading-[.92] tracking-[0.08em] text-silver sm:text-[76px] lg:text-[96px]">
              VEY<span className="text-aurora">LORIA</span>
            </h1>
            <div className="hero-line mt-7 max-w-md" />
            <p className="mt-6 max-w-xl text-[15px] leading-7 text-mist/80 sm:text-base">
              Um universo de histórias, personagens e possibilidades. Crie seu personagem,
              encontre jogadores e escreva sua própria aventura.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href={user ? "/home" : "/register"} className={buttonClass("primary", "group px-7 py-3.5 text-sm")}>
                {user ? "Voltar ao meu universo" : "Criar meu personagem"}
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link href={user ? "/explore" : "/login"} className={buttonClass("secondary", "px-7 py-3.5 text-sm")}>
                {user ? "Explorar salas" : "Já tenho uma conta"}
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-[11px] text-mist/45">
              <span className="flex items-center gap-1.5"><ShieldCheck size={13} className="text-violet-300/70" /> Contas protegidas</span>
              <span className="flex items-center gap-1.5"><MessageCircle size={13} className="text-violet-300/70" /> Tempo real</span>
              <span className="flex items-center gap-1.5"><BookOpen size={13} className="text-violet-300/70" /> Histórico permanente</span>
            </div>
          </div>

          <div className="relative mx-auto flex min-h-[440px] w-full max-w-[520px] items-center justify-center lg:min-h-[620px]">
            <div className="absolute h-[330px] w-[330px] rounded-full border border-violet-300/10 sm:h-[440px] sm:w-[440px]" />
            <div className="absolute h-[250px] w-[250px] animate-spinSlow rounded-full border border-dashed border-white/10 sm:h-[350px] sm:w-[350px]" />
            <div className="absolute h-[190px] w-[190px] rounded-full bg-violet-600/10 blur-3xl sm:h-[280px] sm:w-[280px]" />

            <div className="sigil-ring relative grid h-40 w-40 place-items-center rounded-full border border-white/10 bg-[#0a0e1c]/70 shadow-glow backdrop-blur-xl sm:h-56 sm:w-56">
              <svg viewBox="0 0 200 200" className="absolute h-[115%] w-[115%] animate-spinSlow opacity-50">
                <circle cx="100" cy="100" r="92" fill="none" stroke="rgba(196,181,253,.18)" strokeWidth=".7" strokeDasharray="2 8" />
                <circle cx="100" cy="8" r="2" fill="#d8b56a" />
                <circle cx="100" cy="192" r="1.4" fill="#7dd3fc" />
                <path d="M12 100h8M180 100h8M100 12v8M100 180v8" stroke="rgba(196,181,253,.3)" strokeWidth=".8" />
              </svg>
              <div className="relative h-[58%] w-[58%]">
                <svg viewBox="0 0 64 64" fill="none" className="h-full w-full drop-shadow-[0_0_24px_rgba(139,92,246,.65)]">
                  <defs>
                    <linearGradient id="hero-sigil" x1="9" y1="4" x2="54" y2="61">
                      <stop stopColor="#ffffff" /><stop offset=".4" stopColor="#c4b5fd" />
                      <stop offset=".7" stopColor="#7dd3fc" /><stop offset="1" stopColor="#d8b56a" />
                    </linearGradient>
                  </defs>
                  <path d="M14 15 32 51l18-36-9 2-9 18-9-18-9 2Z" fill="url(#hero-sigil)" />
                  <circle cx="32" cy="32" r="30" stroke="url(#hero-sigil)" strokeOpacity=".25" />
                </svg>
              </div>
            </div>

            <div className="absolute left-0 top-[15%] animate-float rounded-2xl border border-white/10 bg-[#0c1120]/85 p-3.5 shadow-card backdrop-blur-xl [animation-delay:-2s] sm:left-2">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full border border-violet-300/30 bg-violet-500/15 font-display text-xs text-violet-200">A</span>
                <div>
                  <p className="text-[11px] font-semibold text-silver">Aurora</p>
                  <p className="font-accent text-[13px] italic text-gold/80">Rainha da Alvorada</p>
                </div>
              </div>
            </div>

            <div className="absolute bottom-[16%] right-0 animate-float rounded-2xl border border-white/10 bg-[#0c1120]/85 p-3.5 shadow-card backdrop-blur-xl [animation-delay:-4s] sm:right-2">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-silver">Círculo dos Viajantes</p>
                  <p className="text-[10px] text-mist/50">7 almas escrevendo agora</p>
                </div>
              </div>
            </div>

            <div className="absolute right-[6%] top-[8%] animate-float rounded-full border border-gold/25 bg-gold/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold/80 [animation-delay:-1s]">
              Lendas em tempo real
            </div>
          </div>
        </section>

        <section id="universo" className="relative border-y border-white/[0.06] bg-[#080b15]/60 py-20">
          <div className="mx-auto max-w-4xl px-6 text-center">
            <div className="mx-auto mb-5 h-8 w-px bg-gradient-to-b from-transparent via-gold/50 to-transparent" />
            <p className="font-accent text-2xl italic leading-relaxed text-violet-100/75 sm:text-3xl">
              “Nenhuma história é pequena quando encontra alguém disposto a vivê-la.”
            </p>
            <p className="mt-4 text-[10px] uppercase tracking-[0.3em] text-mist/35">Crônicas de Veyloria</p>
          </div>
        </section>

        <section id="recursos" className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
          <div className="mb-12 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-gold/70">Feito para durar</p>
              <h2 className="font-display text-3xl font-semibold tracking-wide text-silver sm:text-4xl">Mais que um chat. Um mundo.</h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-mist/55">
              Cada detalhe foi pensado para sessões longas, personagens profundos e comunidades que crescem.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, text }, index) => (
              <article key={title} className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.022] p-6 transition duration-300 hover:-translate-y-1 hover:border-violet-300/20 hover:bg-white/[0.04]">
                <span className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-violet-500/[0.06] blur-2xl transition group-hover:bg-violet-500/[0.12]" />
                <span className="mb-6 grid h-11 w-11 place-items-center rounded-xl border border-violet-300/15 bg-violet-500/[0.07] text-violet-200">
                  <Icon size={19} />
                </span>
                <p className="mb-1 text-[10px] font-semibold tracking-[0.2em] text-mist/25">0{index + 1}</p>
                <h3 className="font-display text-lg text-silver">{title}</h3>
                <p className="mt-2 text-[13px] leading-6 text-mist/55">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="comecar" className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-violet-300/15 bg-gradient-to-br from-[#151030] via-[#0d1122] to-[#081019] px-6 py-14 sm:px-12 lg:px-16">
            <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />
            <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-blue-600/10 blur-3xl" />
            <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_.8fr]">
              <div>
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.24em] text-gold/70">Seu primeiro capítulo</p>
                <h2 className="font-display text-3xl font-semibold leading-tight tracking-wide text-silver sm:text-4xl">
                  O universo não escreve sozinho.
                </h2>
                <p className="mt-4 max-w-lg text-sm leading-7 text-mist/65">
                  Crie sua conta, dê um nome ao seu personagem e encontre as pessoas com quem a próxima história acontece.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
                <Link href={user ? "/home" : "/register"} className={buttonClass("gold", "px-7 py-3.5")}>
                  {user ? "Continuar jornada" : "Criar conta gratuita"}
                </Link>
                <Link href={user ? "/explore" : "/login"} className={buttonClass("secondary", "px-7 py-3.5")}>
                  {user ? "Explorar" : "Entrar"}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-7 text-[11px] text-mist/35 sm:flex-row sm:px-8">
          <Logo compact />
          <p>Um universo de histórias, personagens e possibilidades.</p>
          <p>© {new Date().getFullYear()} Veyloria</p>
        </div>
      </footer>
    </div>
  );
}
