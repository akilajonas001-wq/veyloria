"use client";

import { cn } from "@/lib/utils";

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex cursor-pointer items-center justify-between gap-6 py-3", disabled && "cursor-not-allowed opacity-50")}>
      <span>
        <span className="block text-sm font-medium text-silver">{label}</span>
        {description && <span className="mt-0.5 block text-xs leading-relaxed text-mist/55">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full border transition",
          checked ? "border-violet-300/40 bg-violet-500/80" : "border-white/10 bg-white/[0.07]"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-[21px]" : "translate-x-0.5"
          )}
        />
      </button>
    </label>
  );
}
