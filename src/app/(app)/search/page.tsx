import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Compass, Search, Sparkles, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { presenceExpr } from "@/lib/permissions";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchUserCard, type SearchUser } from "@/components/search-user-card";
import { PublicRoomCard } from "@/components/rooms/public-room-card";
import { RoomCard } from "@/components/rooms/room-card";
import { buttonClass } from "@/components/ui/button";
import type { RoomSummary } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Buscar" };

const PAGE_SIZE = 24;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const viewer = await requireUser();
  const params = await searchParams;
  const rawQuery = (params.q || "").trim().slice(0, 80);
  const q = rawQuery.replace(/^[#@]+/, "").trim();
  const page = Math.max(1, Number.parseInt(params.page || "1", 10) || 1);

  const userConditions = ["u.status = 'active'"];
  const userValues: unknown[] = [viewer.id];
  let userOrder = "u.last_seen_at DESC NULLS LAST, u.username ASC";
  if (q) {
    userValues.push(q);
    userConditions.push(`(u.username ILIKE '%' || $2 || '%' OR p.rpg_name ILIKE '%' || $2 || '%' OR u.id::text ILIKE $2 || '%')`);
    userOrder = `CASE
        WHEN lower(u.username::text) = lower($2) THEN 0
        WHEN u.username ILIKE $2 || '%' THEN 1
        WHEN p.rpg_name ILIKE $2 || '%' THEN 2
        ELSE 3
      END, u.last_seen_at DESC NULLS LAST, u.username ASC`;
  }
  const userRows = await query<SearchUser>(
    `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
            f.css_class AS frame_css_class, f.image_url AS frame_image_url,
            ${presenceExpr("u", "us")} AS presence, u.created_at
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       JOIN user_settings us ON us.user_id = u.id
       LEFT JOIN frames f ON f.id = p.equipped_frame_id
      WHERE ${userConditions.join(" AND ")}
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
        )
      ORDER BY ${userOrder}
      LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    userValues
  );
  const userCount = await one<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM users u
       JOIN profiles p ON p.user_id = u.id
      WHERE ${userConditions.join(" AND ")}
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
        )`,
    userValues
  );
  const userTotal = Number(userCount?.count ?? 0);
  const userPages = Math.max(1, Math.ceil(userTotal / PAGE_SIZE));

  const roomConditions = ["r.deleted_at IS NULL", "(r.is_private = false OR mine.role IS NOT NULL)"];
  const roomValues: unknown[] = [viewer.id];
  if (q) {
    roomValues.push(`%${q}%`);
    roomConditions.push(`(r.name ILIKE $${roomValues.length} OR r.description ILIKE $${roomValues.length})`);
  }
  const roomRows = page === 1
    ? await query<RoomSummary>(
        `SELECT r.id, r.public_id, r.invite_code, r.name, r.description, r.cover_url, r.background_url,
                r.background_overlay, r.background_position, r.is_private, r.join_policy, r.owner_id,
                u.username AS owner_username, p.avatar_url AS owner_avatar,
                (SELECT count(*) FROM room_members rm2 WHERE rm2.room_id = r.id)::int AS member_count,
                mine.role, r.created_at, r.last_activity_at
           FROM rooms r
           JOIN users u ON u.id = r.owner_id
           JOIN profiles p ON p.user_id = u.id
           LEFT JOIN room_members mine ON mine.room_id = r.id AND mine.user_id = $1
          WHERE ${roomConditions.join(" AND ")}
          ORDER BY r.last_activity_at DESC
          LIMIT 12`,
        roomValues
      )
    : [];

  const titles = await getEquippedTitlesForUsers(userRows.map((user) => user.id));
  const total = userTotal + roomRows.length;

  const searchParamsForPage = (targetPage: number) => {
    const next = new URLSearchParams();
    if (rawQuery) next.set("q", rawQuery);
    if (targetPage > 1) next.set("page", String(targetPage));
    const value = next.toString();
    return value ? `/search?${value}` : "/search";
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:py-9">
      <div className="mb-6">
        <p className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-500/[0.05] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-200/70">
          <Sparkles size={10} /> Busca universal
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">
          {rawQuery ? `Resultados para “${rawQuery}”` : "Descobrir Veyloria"}
        </h1>
        <p className="mt-1 text-sm text-mist/55">
          {rawQuery
            ? `${total} resultado${total === 1 ? "" : "s"} entre viajantes e salas${userTotal > userRows.length ? ` · página ${page} de ${userPages}` : ""}.`
            : "Viajantes ativos e salas que podem receber sua próxima história."}
        </p>
      </div>

      <form className="mb-8 flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35" />
          <input
            name="q"
            defaultValue={rawQuery}
            autoFocus={!rawQuery}
            placeholder="Buscar por #usuário, personagem ou sala..."
            className="field pl-10"
            aria-label="Buscar em Veyloria"
          />
        </div>
        <button type="submit" className={buttonClass("primary", "shrink-0 px-5")}>Buscar</button>
      </form>

      {total === 0 ? (
        <EmptyState
          icon={Search}
          title={rawQuery ? "Nenhum resultado" : "Nada por aqui ainda"}
          description={rawQuery ? "Tente outro nome de viajante, personagem ou sala. A busca não diferencia maiúsculas de minúsculas e aceita # antes do nome." : "Ainda não há outros viajantes ou salas visíveis. Convide alguém ou crie a primeira sala."}
          action={<Link href="/explore" className={buttonClass("secondary", "text-xs")}>Explorar salas</Link>}
        />
      ) : (
        <div className="space-y-9">
          {userRows.length > 0 && (
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
                  <Users size={12} className="text-violet-300/60" /> Viajantes ({userTotal})
                </h2>
                <Link
                  href={rawQuery ? `/search/users?q=${encodeURIComponent(rawQuery)}` : "/search/users"}
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-violet-300/80 hover:text-violet-200"
                >
                  Ver todos os usuários <ChevronRight size={11} />
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {userRows.map((user) => (
                  <SearchUserCard key={user.id} user={user} titles={titles.get(user.id) ?? []} />
                ))}
              </div>

              {userPages > 1 && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  {page > 1 && (
                    <Link href={searchParamsForPage(page - 1)} className={buttonClass("secondary", "text-xs")}>
                      <ChevronLeft size={12} /> Anterior
                    </Link>
                  )}
                  <span className="px-2 text-[10px] text-mist/40">Página {page} de {userPages}</span>
                  {page < userPages && (
                    <Link href={searchParamsForPage(page + 1)} className={buttonClass("secondary", "text-xs")}>
                      Próxima <ChevronRight size={12} />
                    </Link>
                  )}
                </div>
              )}
            </section>
          )}

          {roomRows.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
                <Compass size={12} className="text-ice/60" /> Salas ({roomRows.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {roomRows.map((room) =>
                  room.role ? <RoomCard key={room.id} room={room} /> : <PublicRoomCard key={room.id} room={room} />
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
