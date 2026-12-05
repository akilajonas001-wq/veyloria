import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-violet-300", className)}
      aria-label="Carregando"
    />
  );
}

export function PageSpinner({ label = "Reunindo as estrelas..." }: { label?: string }) {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="relative grid h-16 w-16 place-items-center">
          <span className="absolute inset-0 animate-spinSlow rounded-full border border-dashed border-violet-300/40" />
          <span className="absolute inset-2 animate-pulseGlow rounded-full bg-violet-500/20 blur-xl" />
          <span className="h-2 w-2 rounded-full bg-violet-300 shadow-[0_0_20px_#c4b5fd]" />
        </div>
        <p className="text-xs uppercase tracking-[0.22em] text-mist/60">{label}</p>
      </div>
    </div>
  );
}
