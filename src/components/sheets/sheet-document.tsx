import { cn } from "@/lib/utils";
import { isSheetImageUrl } from "@/lib/sheet-markup";
import { SheetContent } from "@/components/sheets/sheet-content";

export function SheetDocument({
  name,
  content,
  data,
  imageUrl,
  backgroundUrl,
  className,
  emptyLabel,
  onAddImage,
}: {
  name?: string | null;
  content: string | null | undefined;
  data?: Record<string, string> | null;
  imageUrl?: string | null;
  backgroundUrl?: string | null;
  className?: string;
  emptyLabel?: string;
  onAddImage?: (placeholderIndex: number) => void;
}) {
  const background = backgroundUrl && isSheetImageUrl(backgroundUrl) ? backgroundUrl : null;
  const portrait = imageUrl && isSheetImageUrl(imageUrl) ? imageUrl : null;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0a0e1b] shadow-[inset_0_1px_0_rgba(255,255,255,.04)]",
        className
      )}
    >
      {background ? (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url("${background}")` }}
          aria-hidden="true"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-violet-500/[0.07] via-transparent to-ice/[0.05]" aria-hidden="true" />
      )}
      <div
        className={cn("absolute inset-0", background ? "bg-[#060812]/[0.78]" : "bg-transparent")}
        aria-hidden="true"
      />
      <div className="relative space-y-4 px-4 py-5 sm:px-6 sm:py-6">
        {portrait && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={portrait}
            alt={name ? `Retrato de ${name}` : "Retrato da ficha"}
            className="mx-auto max-h-[220px] w-auto max-w-full rounded-xl border border-white/10 object-contain shadow-[0_24px_60px_-30px_rgba(0,0,0,.95)]"
          />
        )}
        <SheetContent content={content} data={data} emptyLabel={emptyLabel} onAddImage={onAddImage} />
      </div>
    </div>
  );
}
