import { cn } from "@/lib/utils";
import { isSheetImageUrl } from "@/lib/sheet-markup";

/** Miniatura da foto da ficha, usada no cabeçalho ao abrir a ficha. */
export function SheetPortrait({
  src,
  name,
  className,
}: {
  src?: string | null;
  name?: string | null;
  className?: string;
}) {
  if (!src || !isSheetImageUrl(src)) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name ? `Retrato de ${name}` : "Retrato da ficha"}
      className={cn(
        "h-12 w-10 shrink-0 rounded-xl border border-white/12 bg-[#080b16] object-cover shadow-[0_10px_26px_-16px_rgba(0,0,0,.95)] sm:h-16 sm:w-12",
        className
      )}
    />
  );
}
