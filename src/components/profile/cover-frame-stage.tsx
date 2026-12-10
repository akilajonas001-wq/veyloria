"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { frameGlowFilter, type FrameEffectStyle } from "@/lib/frames";

export type CoverFrameEffect = {
  style: FrameEffectStyle;
  color: string;
  intensity: number;
};

export type CoverFrameTransform = {
  scale: number;
  offsetX: number;
  offsetY: number;
  stretchX: number;
  stretchY: number;
};

const glowPercent = (intensity: number) => `${Math.round(Math.min(1, intensity / 2) * 100)}%`;

/**
 * Moldura de capa em palco: fica sobre o cabeçalho do perfil, sem recorte, para
 * que os ornamentos e efeitos possam transbordar para fora da capa.
 *
 * As camadas internas são preenchidas pelo CSS de cada moldura
 * (`cover-frame-*`): aura, partículas, ornamentos e um brilho que segue o
 * ponteiro do mouse. O estúdio ainda pode sobrepor até dois efeitos temáticos
 * (os mesmos dos avatares) e transformar o conjunto (tamanho/largura/malha).
 */
export function CoverFrameStage({
  cssClass,
  effect,
  effect2,
  transform,
  color,
}: {
  cssClass: string | null;
  effect?: CoverFrameEffect | null;
  effect2?: CoverFrameEffect | null;
  transform?: CoverFrameTransform | null;
  color?: string | null;
}) {
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = frameRef.current?.closest<HTMLElement>(".cover-stage");
    if (!stage) return;

    let frame = 0;
    const onMove = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const x = ((event.clientX - box.left) / box.width) * 100;
      const y = ((event.clientY - box.top) / box.height) * 100;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        stage.style.setProperty("--cover-mx", `${x.toFixed(2)}%`);
        stage.style.setProperty("--cover-my", `${y.toFixed(2)}%`);
        stage.dataset.coverActive = "true";
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(frame);
      stage.dataset.coverActive = "false";
    };

    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
      stage.dataset.coverActive = "false";
    };
  }, []);

  if (!cssClass) return null;

  const effectStyle = effect && effect.style !== "none" ? effect.style : null;
  const effectStyle2 = effect2 && effect2.style !== "none" ? effect2.style : null;
  const hasEffects = Boolean(effectStyle || effectStyle2);
  const glowFilter = frameGlowFilter([effect, effect2]);

  const vars: CSSProperties = {
    ...(transform
      ? ({
          "--cover-scale": transform.scale,
          "--cover-ox": transform.offsetX,
          "--cover-oy": transform.offsetY,
          "--cover-sx": transform.stretchX,
          "--cover-sy": transform.stretchY,
        } as CSSProperties)
      : {}),
    ...(color ? ({ "--cover-a": color } as CSSProperties) : {}),
    ...(hasEffects
      ? ({
          "--fx-color": effect?.color ?? "#a78bfa",
          "--fx-strength": effect?.intensity ?? 1,
          "--fx-glow": glowPercent(effect?.intensity ?? 1),
          "--fx2-color": effect2?.color ?? "#7dd3fc",
          "--fx2-strength": effect2?.intensity ?? 1,
          "--fx2-glow": glowPercent(effect2?.intensity ?? 1),
          ...(glowFilter ? { "--frame-glow-filter": glowFilter } : {}),
        } as CSSProperties)
      : {}),
  };

  return (
    <div
      className={cn(
        "cover-stage-frame pointer-events-none absolute inset-x-0 top-0 z-[5] h-44 sm:h-60",
        effectStyle && `frame-fx-style-${effectStyle}`,
        effectStyle2 && `frame-fx2-style-${effectStyle2}`
      )}
      style={vars}
      aria-hidden
    >
      <div
        ref={frameRef}
        className={cn("cover-frame", cssClass)}
        style={color ? ({ "--cover-a": color } as CSSProperties) : undefined}
      >
        <span className="cover-aura" />
        <span className="cover-particles" />
        <span className="cover-ornament" />
        <span className="cover-cursor" />
        {hasEffects && (
          <>
            <span className="frame-fx" />
            <span className="frame-fx-sparks" />
            <span className="frame-fx-b" />
            <span className="frame-fx-sparks-b" />
          </>
        )}
      </div>
    </div>
  );
}
