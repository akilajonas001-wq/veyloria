import { cn } from "@/lib/utils";

export function Sigil({ className, size = 38 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sigil-grad" x1="9" y1="4" x2="54" y2="61" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f4f0ff" />
          <stop offset=".38" stopColor="#c4b5fd" />
          <stop offset=".68" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#d8b56a" />
        </linearGradient>
        <radialGradient id="sigil-core" cx=".5" cy=".42" r=".6">
          <stop stopColor="#8b5cf6" stopOpacity=".55" />
          <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="25" stroke="url(#sigil-grad)" strokeOpacity=".33" strokeWidth=".8" />
      <circle cx="32" cy="32" r="20.5" stroke="url(#sigil-grad)" strokeOpacity=".16" strokeWidth=".6" strokeDasharray="2 3" />
      <circle cx="32" cy="32" r="26" fill="url(#sigil-core)" />
      <path d="M17 18.5 32 47l15-28.5-7.1 1.1L32 35.4l-7.9-15.8L17 18.5Z" fill="url(#sigil-grad)" />
      <path d="M32 8v5M32 51v5M8 32h5M51 32h5" stroke="url(#sigil-grad)" strokeWidth=".9" strokeLinecap="round" strokeOpacity=".7" />
      <circle cx="32" cy="7.5" r="1.4" fill="#d8b56a" />
      <circle cx="56.5" cy="32" r="1" fill="#7dd3fc" />
    </svg>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Sigil size={compact ? 30 : 38} />
      {!compact && (
        <span className="font-display text-[21px] font-semibold tracking-[0.24em] text-silver">
          VEYLORIA
        </span>
      )}
    </span>
  );
}
