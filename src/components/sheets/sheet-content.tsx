"use client";

import { useMemo } from "react";
import { ImagePlus } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  isSheetImageUrl,
  legacySheetContent,
  parseSheetMarkup,
  type SheetMarkupLine,
} from "@/lib/sheet-markup";

export function SheetContent({
  content,
  data,
  onAddImage,
  className,
  emptyLabel = "Esta ficha ainda não tem anotações.",
}: {
  content: string | null | undefined;
  data?: Record<string, string> | null;
  onAddImage?: (placeholderIndex: number) => void;
  className?: string;
  emptyLabel?: string;
}) {
  const source = content?.trim() ? content : legacySheetContent(data);
  const lines = useMemo(() => parseSheetMarkup(source), [source]);
  const visible = lines.filter((line) => line.blank || line.parts.length > 0);

  if (!source.trim() || visible.every((line) => line.blank)) {
    return (
      <p className={cn("rounded-xl border border-dashed border-white/[0.09] px-4 py-6 text-center text-[12px] text-mist/50", className)}>
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className={cn("sheet-content font-body text-[13px] leading-6 text-silver/90 sm:text-[14px] sm:leading-7", className)}>
      {visible.map((line, index) => (
        <SheetLine key={index} line={line} onAddImage={onAddImage} />
      ))}
    </div>
  );
}

function SheetLine({
  line,
  onAddImage,
}: {
  line: SheetMarkupLine;
  onAddImage?: (placeholderIndex: number) => void;
}) {
  if (line.blank) return <div className="h-3" aria-hidden="true" />;

  return (
    <p className={cn("min-h-[1.4em] whitespace-pre-wrap", line.align === "center" && "text-center")}>
      {line.parts.map((part, index) => {
        if (part.type === "text") {
          return (
            <span
              key={index}
              style={part.color ? { color: part.color } : undefined}
              className={cn(part.italic && "italic")}
            >
              {part.text}
            </span>
          );
        }

        if (part.url && isSheetImageUrl(part.url)) {
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={index}
              src={part.url}
              alt=""
              loading="lazy"
              className={cn(
                "my-2.5 block max-h-52 w-auto max-w-full rounded-xl border border-white/10 object-contain shadow-[0_18px_45px_-25px_rgba(0,0,0,.9)]",
                line.imageAlign === "center" ? "mx-auto" : "mr-auto"
              )}
            />
          );
        }

        if (onAddImage && part.placeholder !== null) {
          return (
            <span key={index} className={cn("my-2 block", line.imageAlign === "center" && "text-center")}>
              <button
                type="button"
                onClick={() => onAddImage(part.placeholder as number)}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-violet-300/35 bg-violet-500/[0.08] px-3 py-2 text-[11px] font-medium text-violet-200 transition hover:border-violet-300/60 hover:bg-violet-500/15"
              >
                <ImagePlus size={13} /> Adicionar imagem
              </button>
            </span>
          );
        }

        return null;
      })}
    </p>
  );
}
