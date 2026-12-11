import type { CSSProperties } from "react";
import { cn, initials } from "@/lib/utils";
import { frameGlowFilter, type FrameEffectStyle } from "@/lib/frames";

const SIZES = {
  xs: "h-7 w-7 text-[9px]",
  sm: "h-9 w-9 text-[11px]",
  md: "h-12 w-12 text-sm",
  lg: "h-[74px] w-[74px] text-xl",
  xl: "h-28 w-28 text-3xl",
  "2xl": "h-36 w-36 text-4xl",
  profile: "h-28 w-28 text-4xl md:h-44 md:w-44 md:text-5xl",
  editor: "h-40 w-40 text-5xl sm:h-56 sm:w-56 md:h-72 md:w-72",
};

/** Tamanho aproximado em px de cada avatar, usado para o srcset responsivo. */
const SIZE_PX: Record<keyof typeof SIZES, number> = {
  xs: 28,
  sm: 36,
  md: 48,
  lg: 74,
  xl: 112,
  "2xl": 144,
  profile: 176,
  editor: 288,
};

/** Larguras geradas sob demanda por /api/frame-image. */
const FRAME_WIDTHS = [96, 128, 160, 192, 224, 288, 384, 512, 768, 1024, 1280];

function frameSrcSet(url: string) {
  if (!url.startsWith("/uploads/frames/")) return undefined;
  return FRAME_WIDTHS.map(
    (width) => `/api/frame-image?src=${encodeURIComponent(url)}&w=${width} ${width}w`
  ).join(", ");
}

const SMALL_SIZES = new Set<keyof typeof SIZES>(["xs", "sm"]);
const LARGE_SIZES = new Set<keyof typeof SIZES>(["xl", "2xl", "profile", "editor"]);

const glowPercent = (intensity: number) => `${Math.round(Math.min(1, intensity / 2) * 100)}%`;

export function Avatar({
  username,
  src,
  frameClass,
  frameImage,
  frameTransform,
  frameDisplay,
  frameEffect,
  frameEffect2,
  size = "md",
  className,
  presence,
  position,
  reserve = "none",
  still = false,
  priority = false,
}: {
  username: string;
  src?: string | null;
  frameClass?: string | null;
  frameImage?: string | null;
  /**
   * Enquadramento ao vivo usado pelo estúdio de molduras. No site a arte já é
   * servida assada no canvas oficial, então as páginas normais continuam
   * usando o enquadramento padrão.
   */
  frameTransform?: {
    scale: number;
    offsetX: number;
    offsetY: number;
    /** Altura/largura da arte original (1 para artes quadradas). */
    ratio?: number;
  } | null;
  /**
   * Quantos diâmetros de avatar a arte assada ocupa (2 = 200%). A malha pode
   * crescer o canvas; no site esse valor chega pelas classes frame-fx-*.
   */
  frameDisplay?: number | null;
  /**
   * Efeito temático ao vivo (usado pelo estúdio). No site o estilo e a cor vêm
   * das classes frame-fx-* da moldura equipada.
   */
  frameEffect?: { style: FrameEffectStyle; color: string; intensity: number } | null;
  /** Segundo efeito ao vivo, combinado com o primeiro no estúdio. */
  frameEffect2?: { style: FrameEffectStyle; color: string; intensity: number } | null;
  size?: keyof typeof SIZES;
  className?: string;
  presence?: string | null;
  position?: { x: number; y: number; zoom: number } | null;
  /**
   * Cria espaço de layout para a arte/efeitos não cobrirem vizinhos. A margem
   * é calculada a partir do `--frame-display` real da moldura equipada.
   */
  reserve?: "none" | "left" | "right" | "both";
  /**
   * Congela as animações (miniaturas e listas do estúdio). Avatares `xs` e
   * `sm` de listas já congelam sozinhos; o do cabeçalho (`priority`) anima.
   */
  still?: boolean;
  /** Carrega a arte imediatamente, sem lazy (cabeçalho). */
  priority?: boolean;
}) {
  const display = frameDisplay && frameDisplay > 0 ? frameDisplay : 2;
  const meshVars = frameDisplay
    ? ({
        "--frame-art-size": `${display * 100}%`,
        "--frame-display": display,
      } as CSSProperties)
    : undefined;

  const style = position
    ? { objectPosition: `${position.x}% ${position.y}%`, transform: `scale(${position.zoom || 1})` }
    : undefined;
  const dotColor =
    presence === "online" ? "bg-emerald-400" : presence === "away" ? "bg-amber-400" : presence === "invisible" ? "bg-zinc-500" : "bg-zinc-600";
  const effectStyle = frameEffect && frameEffect.style !== "none" ? frameEffect.style : null;
  const effectStyle2 = frameEffect2 && frameEffect2.style !== "none" ? frameEffect2.style : null;
  /* Miniaturas mantêm a arte e os dois efeitos, mas sem animação. Em listas e
     no chat há dezenas de avatares; cada camada animada com máscara e filtro
     custa um recálculo de estilo por quadro e engasga a rolagem. O avatar do
     cabeçalho é a exceção (`priority`): aparece uma vez e dá vida ao site. */
  const freezeEffects = still || (SMALL_SIZES.has(size) && !priority);
  const glowFilter = frameGlowFilter([frameEffect, frameEffect2]);
  const effectVars =
    effectStyle || effectStyle2
      ? ({
          "--fx-color": frameEffect?.color ?? "#a78bfa",
          "--fx-strength": frameEffect?.intensity ?? 1,
          "--fx-glow": glowPercent(frameEffect?.intensity ?? 1),
          "--fx2-color": frameEffect2?.color ?? "#7dd3fc",
          "--fx2-strength": frameEffect2?.intensity ?? 1,
          "--fx2-glow": glowPercent(frameEffect2?.intensity ?? 1),
          ...(glowFilter ? { "--frame-glow-filter": glowFilter } : {}),
        } as CSSProperties)
      : undefined;

  return (
    <span
      className={cn(
        "avatar-frame shrink-0",
        frameClass,
        effectStyle && `frame-fx-style-${effectStyle}`,
        effectStyle2 && `frame-fx2-style-${effectStyle2}`,
        `frame-size-${size}`,
        reserve !== "none" && `frame-reserve-${reserve}`,
        freezeEffects && "frame-fx-still",
        SMALL_SIZES.has(size) && "frame-fx-sm",
        LARGE_SIZES.has(size) && "frame-fx-lg",
        className
      )}
      style={meshVars ? { ...effectVars, ...meshVars } : effectVars}
    >
      {frameImage && (
        <>
          <span aria-hidden="true" className="frame-fx" />
          <span aria-hidden="true" className="frame-fx-sparks" />
          <span aria-hidden="true" className="frame-fx-b" />
          <span aria-hidden="true" className="frame-fx-sparks-b" />
        </>
      )}
      <span className={cn("relative block overflow-hidden rounded-full border border-white/15 bg-gradient-to-br from-[#1b2138] to-[#0b0e1a]", SIZES[size])}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="h-full w-full object-cover" style={style} loading="lazy" />
        ) : (
          <span className="grid h-full w-full place-items-center font-display font-semibold tracking-wider text-violet-200/90">
            {initials(username)}
          </span>
        )}
      </span>
      {frameImage &&
        (frameTransform ? (
          // Réplica exata do canvas servido pelo site: a caixa cobre `display`
          // diâmetros de avatar, a arte é encaixada pela largura e centralizada
          // pelos offsets (% do diâmetro). Com malha ativa `display` cresce e a
          // caixa acompanha, então o enquadramento ao vivo é idêntico ao canvas
          // salvo — inclusive quando o zoom passa de 200%.
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-1/2 overflow-hidden"
            style={{ width: `${display * 100}%`, height: `${display * 100}%` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={frameImage}
              alt=""
              className="avatar-frame-image pointer-events-none absolute max-h-none max-w-none object-contain"
              style={{
                left: `${50 + frameTransform.offsetX / display}%`,
                top: `${50 + frameTransform.offsetY / display}%`,
                width: `${(frameTransform.scale / display) * 100}%`,
                height: "auto",
                transform: "translate(-50%, -50%)",
              }}
            />
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={frameImage}
            alt=""
            aria-hidden="true"
            className="avatar-frame-image pointer-events-none absolute inset-[-14%] h-[128%] w-[128%] object-contain"
            srcSet={frameSrcSet(frameImage)}
            sizes={`${Math.round(SIZE_PX[size] * display)}px`}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
          />
        ))}
      {presence && (
        <span
          className={cn(
            "absolute bottom-[2%] right-[2%] z-10 h-2.5 w-2.5 rounded-full border-2 border-[#070a14]",
            dotColor
          )}
          title={presence}
        />
      )}
    </span>
  );
}
