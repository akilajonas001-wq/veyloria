"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Moldura de capa em palco: fica sobre o cabeçalho do perfil, sem recorte, para
 * que os ornamentos e efeitos possam transbordar para fora da capa.
 *
 * As camadas internas são preenchidas pelo CSS de cada moldura
 * (`cover-frame-*`): aura, partículas, ornamentos e um brilho que segue o
 * ponteiro do mouse.
 */
export function CoverFrameStage({
  cssClass,
  tall = false,
}: {
  cssClass: string | null;
  tall?: boolean;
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

  return (
    <div
      className={cn(
        "cover-stage-frame pointer-events-none absolute inset-x-0 top-0 z-[5] h-44 sm:h-56",
        tall && "sm:h-64"
      )}
      aria-hidden
    >
      <div ref={frameRef} className={cn("cover-frame", cssClass)}>
        <span className="cover-aura" />
        <span className="cover-particles" />
        <span className="cover-ornament" />
        <span className="cover-cursor" />
      </div>
    </div>
  );
}
