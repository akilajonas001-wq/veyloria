import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.09] bg-white/[0.015] px-6 py-12 text-center", className)}>
      <div className="relative mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-violet-300/15 bg-violet-500/[0.07] text-violet-300/80">
        <div className="absolute inset-0 rounded-2xl bg-violet-500/10 blur-xl" />
        <Icon size={22} />
      </div>
      <h3 className="font-display text-base font-semibold text-silver">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-mist/60">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
