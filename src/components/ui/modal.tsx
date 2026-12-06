"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const modalStack: symbol[] = [];
let previousBodyOverflow = "";

export function Modal({
  open,
  onClose,
  title,
  description,
  leading,
  children,
  footer,
  className,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Elemento curto exibido à esquerda do título, como um retrato. */
  leading?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const token = Symbol("modal");
    modalStack.push(token);
    if (modalStack.length === 1) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (modalStack[modalStack.length - 1] !== token) return;
      onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const index = modalStack.indexOf(token);
      if (index >= 0) modalStack.splice(index, 1);
      if (modalStack.length === 0) document.body.style.overflow = previousBodyOverflow;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true">
      <button
        aria-label="Fechar"
        className="absolute inset-0 cursor-default bg-[#03040a]/80 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className={cn(
          "relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0b0f1d] shadow-[0_40px_120px_-20px_rgba(0,0,0,1)] sm:rounded-2xl",
          {
            sm: "sm:max-w-sm",
            md: "sm:max-w-lg",
            lg: "sm:max-w-2xl",
            xl: "sm:max-w-4xl",
          }[size],
          className
        )}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-violet-500/[0.08] to-transparent" />
        {(title || description || leading) && (
          <div className="relative flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {leading}
              <div className="min-w-0">
                {title && <h2 className="font-display text-lg font-semibold tracking-wide text-silver">{title}</h2>}
                {description && <p className="mt-1 text-xs leading-relaxed text-mist/70">{description}</p>}
              </div>
            </div>
            <button
              onClick={onClose}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-mist transition hover:bg-white/[0.07] hover:text-silver"
              aria-label="Fechar"
            >
              <X size={16} />
            </button>
          </div>
        )}
        <div className="relative overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="relative border-t border-white/[0.07] px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
