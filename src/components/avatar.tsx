import { cn, initials } from "@/lib/utils";

const SIZES = {
  xs: "h-7 w-7 text-[9px]",
  sm: "h-9 w-9 text-[11px]",
  md: "h-12 w-12 text-sm",
  lg: "h-[74px] w-[74px] text-xl",
  xl: "h-28 w-28 text-3xl",
  "2xl": "h-36 w-36 text-4xl",
  profile: "h-28 w-28 text-4xl md:h-44 md:w-44 md:text-5xl",
};

export function Avatar({
  username,
  src,
  frameClass,
  frameImage,
  size = "md",
  className,
  presence,
  position,
}: {
  username: string;
  src?: string | null;
  frameClass?: string | null;
  frameImage?: string | null;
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

  return (
    <span className={cn("avatar-frame shrink-0", frameClass, className)}>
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
      {frameImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={frameImage}
          alt=""
          aria-hidden="true"
          className="avatar-frame-image pointer-events-none absolute inset-[-14%] h-[128%] w-[128%] object-contain"
        />
      )}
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
