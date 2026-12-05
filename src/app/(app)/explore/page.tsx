import Link from "next/link";
import { Compass, Globe2, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PublicRoomCard } from "@/components/rooms/public-room-card";
import { JoinRoomButton } from "@/components/rooms/join-room-button";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RoomSummary } from "@/types";

export const metadata = { title: "Explorar salas" };
export const dynamic = "force-dynamic";

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; policy?: string; sort?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const q = (params.q || "").trim().slice(0, 80);
  const policy = ["open", "request"].includes(params.policy || "") ? params.policy : "";
  const sort = ["recent", "name", "popular"].includes(params.sort || "") ? params.sort : "recent";

  const conditions = ["r.deleted_at IS NULL", "r.is_private = false"];
  const values: unknown[] = [user.id];
  if (q) {
    values.push(`%${q}%`);
    conditions.push(`(r.name ILIKE $${values.length} OR r.description ILIKE $${values.length})`);
  }
  if (policy) {
    values.push(policy);
    conditions.push(`r.join_policy = $${values.length}`);
  }

  const order = sort === "name" ? "r.name ASC" : sort === "popular" ? "member_count DESC, r.last_activity_at DESC" : "r.last_activity_at DESC";

  const rooms = await query<RoomSummary>(
    `SELECT r.id, r.public_id, r.invite_code, r.name, r.description, r.cover_url, r.background_url,
            r.background_overlay, r.background_position, r.is_private, r.join_policy, r.owner_id,
            u.username AS owner_username, p.avatar_url AS owner_avatar,
            (SELECT count(*) FROM room_members rm2 WHERE rm2.room_id = r.id)::int AS member_count,
            mine.role, r.created_at, r.last_activity_at
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN room_members mine ON mine.room_id = r.id AND mine.user_id = $1
      WHERE ${conditions.join(" AND ")}
        AND NOT EXISTS (SELECT 1 FROM room_bans b WHERE b.room_id = r.id AND b.user_id = $1 AND b.lifted_at IS NULL AND (b.expires_at IS NULL OR b.expires_at > now()))
      ORDER BY ${order}
      LIMIT 60`,
    values
  );

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-7 sm:px-6 lg:py-10">
      <section className="relative mb-8 overflow-hidden rounded-3xl border border-white/[0.075] bg-gradient-to-br from-[#15102e]/80 via-[#0d1122] to-[#080d18] p-6 sm:p-9">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-violet-600/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold/60"><Sparkles size={11} /> Salas públicas</div>
            <h1 className="font-display text-3xl font-semibold tracking-wide text-silver sm:text-4xl">Encontre sua próxima história.</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist/55">Mundos abertos, crônicas em andamento e viajantes procurando novos aliados.</p>
          </div>
          <JoinRoomButton label="Tenho um convite" className={buttonClass("secondary", "text-xs")} />
        </div>
      </section>

      <form className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35" />
          <input name="q" defaultValue={q} placeholder="Buscar sala pelo nome ou descrição..." className="field pl-10" />
        </div>
        <div className="flex gap-2">
          <select name="policy" defaultValue={policy} className="field w-auto min-w-[130px] text-xs">
            <option value="">Todas as entradas</option>
            <option value="open">Entrada aberta</option>
            <option value="request">Com aprovação</option>
          </select>
          <select name="sort" defaultValue={sort} className="field w-auto min-w-[130px] text-xs">
            <option value="recent">Mais recentes</option>
            <option value="popular">Mais populares</option>
            <option value="name">Nome A–Z</option>
          </select>
          <button type="submit" className={buttonClass("primary", "shrink-0 px-4")} aria-label="Filtrar">
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </form>

      <div className="mb-4 flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-[0.18em] text-mist/35"><Globe2 size={11} className="mr-1 inline" /> {rooms.length} sala{rooms.length === 1 ? "" : "s"} encontrada{rooms.length === 1 ? "" : "s"}</p>
        {q && <Link href="/explore" className="text-[11px] text-violet-300/70 hover:text-violet-200">Limpar busca</Link>}
      </div>

      {rooms.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rooms.map((room) => <PublicRoomCard key={room.id} room={room} />)}
        </div>
      ) : (
        <EmptyState
          icon={Compass}
          title={q ? "Nenhuma sala encontrada" : "O horizonte está silencioso"}
          description={q ? "Tente outro nome ou remova os filtros para ampliar a busca." : "Ainda não há salas públicas. Seja o primeiro a abrir um mundo para outros viajantes."}
          action={<Link href="/rooms/new" className={buttonClass("primary", "text-xs")}>Criar uma sala</Link>}
        />
      )}

      <div className="mt-10 flex justify-center">
        <Link href="/home" className={cn(buttonClass("ghost", "text-xs"))}>Voltar ao meu universo</Link>
      </div>
    </div>
  );
}
