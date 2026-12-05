import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "gold";

export function buttonClass(variant: ButtonVariant = "primary", className?: string) {
  return cn(
    {
      primary: "btn-primary",
      secondary: "btn-secondary",
      ghost: "btn-ghost",
      danger: "btn-danger",
      gold: "btn-gold",
    }[variant],
    className
  );
}

export function Button({
  children,
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button className={buttonClass(variant, className)} {...props}>
      {children}
    </button>
  );
}

export function IconButton({
  children,
  className,
  label,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn(
        "inline-grid h-9 w-9 place-items-center rounded-full border border-white/[0.07] bg-white/[0.035] text-mist transition hover:border-violet-300/25 hover:bg-white/[0.07] hover:text-silver disabled:opacity-40",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
