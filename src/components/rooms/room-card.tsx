import Link from "next/link";
import { CalendarDays, Globe2, LockKeyhole, Settings2, Users, ArrowUpRight } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import type { RoomSummary } from "@/types";

export function RoomCover({ room, className }: { room: Pick<RoomSummary, "name" | "cover_url">; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden bg-gradient-to-br from-[#1a1436] via-[#11172b] to-[#091019]", className)}>
      {room.cover_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={room.cover_url} alt="" className="h-full w-full object-cover opacity-90" loading="lazy" />
      ) : (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,.24),transparent_45%),radial-gradient(circle_at_75%_80%,rgba(37,99,235,.16),transparent_45%)]" />
          <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_30%,#fff_0_1px,transparent_1.2px),radial-gradient(circle_at_70%_60%,#c4b5fd_0_1px,transparent_1.2px)] [background-size:120px_120px,170px_170px]" />
          <span className="absolute inset-0 grid place-items-center font-display text-3xl tracking-[0.2em] text-white/25">
            {room.name.slice(0, 1).toUpperCase()}
          </span>
        </>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070a14] via-transparent to-transparent" />
    </div>
  );
}

export function RoomCard({ room, manage = false }: { room: RoomSummary; manage?: boolean }) {
  return (
    <article className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0b0f1d]/75 transition duration-300 hover:-translate-y-0.5 hover:border-violet-300/20 hover:shadow-[0_20px_50px_-25px_rgba(0,0,0,.95)]">
      <Link href={`/rooms/${room.id}`} className="block">
        <RoomCover room={room} className="h-28 w-full" />
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 font-display text-base font-semibold text-silver">{room.name}</h3>
            <span className={cn("chip shrink-0 !gap-1 !px-2 !py-0.5 !text-[11px]", room.is_private ? "text-amber-200/80" : "text-emerald-200/70")}>
              {room.is_private ? <LockKeyhole size={9} /> : <Globe2 size={9} />}
              {room.is_private ? "Privada" : "Pública"}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 min-h-8 text-[11px] leading-4 text-mist/75">
            {room.description || "Uma história ainda sem palavras. Entre e comece."}
          </p>
          <div className="mt-3 flex items-center gap-3 text-[11px] text-mist/70">
            <span className="flex items-center gap-1"><Users size={11} /> {room.member_count}</span>
            <span className="flex items-center gap-1"><CalendarDays size={11} /> {formatDate(room.created_at)}</span>
            {room.role && <span className="ml-auto text-violet-200/85">{room.role === "owner" ? "Proprietário" : room.role === "admin" ? "Admin" : "Membro"}</span>}
          </div>
        </div>
      </Link>
      <div className="absolute right-3 top-3 flex gap-1.5 opacity-0 transition group-hover:opacity-100">
        {manage && (
          <Link
            href={`/rooms/${room.id}?settings=1`}
            aria-label="Gerenciar sala"
            className="grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-[#070a14]/85 text-mist backdrop-blur transition hover:text-silver"
          >
            <Settings2 size={12} />
          </Link>
        )}
        <Link
          href={`/rooms/${room.id}`}
          aria-label="Entrar na sala"
          className="grid h-7 w-7 place-items-center rounded-full border border-violet-300/25 bg-violet-500/20 text-violet-100 backdrop-blur transition hover:bg-violet-500/35"
        >
          <ArrowUpRight size={13} />
        </Link>
      </div>
    </article>
  );
}
