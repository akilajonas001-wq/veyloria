import type { CSSProperties } from "react";
import { cn, initials } from "@/lib/utils";
import type { FrameEffectStyle } from "@/lib/frames";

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

export function Avatar({
  username,
  src,
  frameClass,
  frameImage,
  frameTransform,
  frameEffect,
  size = "md",
  className,
  presence,
  position,
}: {
  username: string;
  src?: string | null;
  frameClass?: string | null;
  frameImage?: string | null;
  /**
   * Enquadramento ao vivo usado pelo estúdio de molduras. No site a arte já é
   * servida assada no canvas de 1200px, então as páginas normais continuam
   * usando o enquadramento padrão.
   */
  frameTransform?: { scale: number; offsetX: number; offsetY: number } | null;
  /**
   * Efeito temático ao vivo (usado pelo estúdio). No site o estilo e a cor vêm
   * das classes frame-fx-* da moldura equipada.
   */
  frameEffect?: { style: FrameEffectStyle; color: string; intensity: number } | null;
  size?: keyof typeof SIZES;
  className?: string;
  presence?: string | null;
  position?: { x: number; y: number; zoom: number } | null;
}) {
  const style = position
    ? { objectPosition: `${position.x}% ${position.y}%`, transform: `scale(${position.zoom || 1})` }
    : undefined;
  const dotColor =
    presence === "online" ? "bg-emerald-400" : presence === "away" ? "bg-amber-400" : presence === "invisible" ? "bg-zinc-500" : "bg-zinc-600";
  const effectStyle = frameEffect && frameEffect.style !== "none" ? frameEffect.style : null;
  const effectVars = effectStyle && frameEffect
    ? ({
        "--fx-color": frameEffect.color,
        "--fx-strength": frameEffect.intensity,
        "--fx-glow": `${Math.round(Math.min(1, frameEffect.intensity / 2) * 100)}%`,
      } as CSSProperties)
    : undefined;

  return (
    <span
      className={cn(
        "avatar-frame shrink-0",
        frameClass,
        effectStyle && `frame-fx-style-${effectStyle}`,
        className
      )}
      style={effectVars}
    >
      {frameImage && <span aria-hidden="true" className="frame-fx" />}
      {frameImage && <span aria-hidden="true" className="frame-fx-sparks" />}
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
          // Réplica exata do canvas de 1200px servido pelo site: caixa de 200%
          // do avatar com recorte, arte encaixada pela largura e centralizada
          // pelos offsets. O que aparece aqui é o PNG final, sem surpresas.
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 block h-[200%] w-[200%] -translate-x-1/2 -translate-y-1/2 overflow-hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={frameImage}
              alt=""
              className="avatar-frame-image pointer-events-none absolute max-h-none max-w-none object-contain"
              style={{
                left: `${50 + frameTransform.offsetX / 2}%`,
                top: `${50 + frameTransform.offsetY / 2}%`,
                width: `${frameTransform.scale * 50}%`,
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
