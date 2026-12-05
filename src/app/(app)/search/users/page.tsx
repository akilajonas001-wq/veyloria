import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { presenceExpr } from "@/lib/permissions";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchUserCard, type SearchUser } from "@/components/search-user-card";
import { buttonClass } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Viajantes" };

const PAGE_SIZE = 30;

export default async function SearchUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const viewer = await requireUser();
  const params = await searchParams;
  const rawQuery = (params.q || "").trim().slice(0, 80);
  const q = rawQuery.replace(/^[#@]+/, "").trim();
  const page = Math.max(1, Number.parseInt(params.page || "1", 10) || 1);

  const conditions = ["u.status = 'active'"];
  const values: unknown[] = [viewer.id];
  let order = "u.last_seen_at DESC NULLS LAST, u.username ASC";
  if (q) {
    values.push(q);
    conditions.push(`(u.username ILIKE '%' || $2 || '%' OR p.rpg_name ILIKE '%' || $2 || '%' OR u.id::text ILIKE $2 || '%')`);
    order = `CASE
        WHEN lower(u.username::text) = lower($2) THEN 0
        WHEN u.username ILIKE $2 || '%' THEN 1
        WHEN p.rpg_name ILIKE $2 || '%' THEN 2
        ELSE 3
      END, u.last_seen_at DESC NULLS LAST, u.username ASC`;
  }

  const rows = await query<SearchUser>(
    `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
            f.css_class AS frame_css_class, f.image_url AS frame_image_url,
            ${presenceExpr("u", "us")} AS presence, u.created_at
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       JOIN user_settings us ON us.user_id = u.id
       LEFT JOIN frames f ON f.id = p.equipped_frame_id
      WHERE ${conditions.join(" AND ")}
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
        )
      ORDER BY ${order}
      LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    values
  );
  const count = await one<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM users u
       JOIN profiles p ON p.user_id = u.id
      WHERE ${conditions.join(" AND ")}
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
        )`,
    values
  );
  const total = Number(count?.count ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const titles = await getEquippedTitlesForUsers(rows.map((row) => row.id));

  const pageHref = (target: number) => {
    const next = new URLSearchParams();
    if (rawQuery) next.set("q", rawQuery);
    if (target > 1) next.set("page", String(target));
    const value = next.toString();
    return value ? `/search/users?${value}` : "/search/users";
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:py-9">
      <div className="mb-6">
        <Link href={rawQuery ? `/search?q=${encodeURIComponent(rawQuery)}` : "/search"} className="text-[10px] font-medium text-violet-300/80 hover:text-violet-200">
          ← Voltar para a busca
        </Link>
        <h1 className="mt-2 flex items-center gap-2 font-display text-2xl font-semibold tracking-wide text-silver sm:text-3xl">
          <Users size={20} className="text-violet-300/70" /> Viajantes
        </h1>
        <p className="mt-1 text-sm text-mist/55">
          {rawQuery ? `${total} viajante${total === 1 ? "" : "s"} correspondem a “${rawQuery}”.` : `${total} viajante${total === 1 ? "" : "s"} em Veyloria.`}
        </p>
      </div>

      <form className="mb-6 flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35" />
          <input name="q" defaultValue={rawQuery} placeholder="Buscar por #usuário ou nome de personagem..." className="field pl-10" aria-label="Buscar viajantes" />
        </div>
        <button type="submit" className={buttonClass("primary", "shrink-0 px-5")}>Buscar</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nenhum viajante"
          description={rawQuery ? "Tente outro nome de usuário ou personagem. A busca aceita # antes do nome." : "Ainda não há outros viajantes visíveis."}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((user) => (
              <SearchUserCard key={user.id} user={user} titles={titles.get(user.id) ?? []} />
            ))}
          </div>

          {pages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              {page > 1 && (
                <Link href={pageHref(page - 1)} className={buttonClass("secondary", "text-xs")}>
                  <ChevronLeft size={12} /> Anterior
                </Link>
              )}
              <span className="px-2 text-[10px] text-mist/40">Página {page} de {pages}</span>
              {page < pages && (
                <Link href={pageHref(page + 1)} className={buttonClass("secondary", "text-xs")}>
                  Próxima <ChevronRight size={12} />
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
