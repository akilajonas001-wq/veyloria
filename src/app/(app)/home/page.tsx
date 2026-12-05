import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  Compass,
  Crown,
  History,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { RoomCard } from "@/components/rooms/room-card";
import { JoinRoomButton } from "@/components/rooms/join-room-button";
import { InvitationCard } from "@/components/rooms/invitation-card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import type { RoomSummary } from "@/types";

export const metadata = { title: "Meu universo" };
export const dynamic = "force-dynamic";

const roomSelect = `
  SELECT r.id, r.public_id, r.invite_code, r.name, r.description, r.cover_url, r.background_url,
         r.background_overlay, r.background_position, r.is_private, r.join_policy, r.owner_id,
         u.username AS owner_username, p.avatar_url AS owner_avatar,
         (SELECT count(*) FROM room_members rm2 WHERE rm2.room_id = r.id)::int AS member_count,
         rm.role, r.created_at, r.last_activity_at
    FROM rooms r
    JOIN users u ON u.id = r.owner_id
    JOIN profiles p ON p.user_id = u.id
    JOIN room_members rm ON rm.room_id = r.id AND rm.user_id = $1
`;

export default async function DashboardPage() {
  const user = await requireUser();

  const [myRooms, joinedRooms, privateRooms, invitations, recent, favorites, stats] = await Promise.all([
    query<RoomSummary>(`${roomSelect} WHERE r.deleted_at IS NULL AND r.owner_id = $1 ORDER BY r.last_activity_at DESC LIMIT 24`, [user.id]),
    query<RoomSummary>(`${roomSelect} WHERE r.deleted_at IS NULL ORDER BY r.last_activity_at DESC LIMIT 24`, [user.id]),
    query<RoomSummary>(`${roomSelect} WHERE r.deleted_at IS NULL AND r.is_private = true ORDER BY r.last_activity_at DESC LIMIT 12`, [user.id]),
    query<{ id: string; room_name: string; cover_url: string | null; inviter: string }>(
      `SELECT i.id, r.name AS room_name, r.cover_url, u.username AS inviter
         FROM room_invitations i
         JOIN rooms r ON r.id = i.room_id AND r.deleted_at IS NULL
         JOIN users u ON u.id = i.inviter_id
        WHERE i.invitee_id = $1 AND i.status = 'pending'
        ORDER BY i.created_at DESC LIMIT 10`,
      [user.id]
    ),
    query<RoomSummary>(
      `SELECT r.id, r.public_id, r.invite_code, r.name, r.description, r.cover_url, r.background_url,
              r.background_overlay, r.background_position, r.is_private, r.join_policy, r.owner_id,
              u.username AS owner_username, p.avatar_url AS owner_avatar,
              (SELECT count(*) FROM room_members rm2 WHERE rm2.room_id = r.id)::int AS member_count,
              rm.role, r.created_at, r.last_activity_at
         FROM recent_rooms rr
         JOIN rooms r ON r.id = rr.room_id AND r.deleted_at IS NULL
         JOIN users u ON u.id = r.owner_id
         JOIN profiles p ON p.user_id = u.id
         JOIN room_members rm ON rm.room_id = r.id AND rm.user_id = $1
        WHERE rr.user_id = $1
        ORDER BY rr.last_visited_at DESC LIMIT 5`,
      [user.id]
    ),
    query<RoomSummary>(
      `SELECT r.id, r.public_id, r.invite_code, r.name, r.description, r.cover_url, r.background_url,
              r.background_overlay, r.background_position, r.is_private, r.join_policy, r.owner_id,
              u.username AS owner_username, p.avatar_url AS owner_avatar,
              (SELECT count(*) FROM room_members rm2 WHERE rm2.room_id = r.id)::int AS member_count,
              rm.role, r.created_at, r.last_activity_at
         FROM favorites f
         JOIN rooms r ON r.id = f.target_id AND r.deleted_at IS NULL
         JOIN users u ON u.id = r.owner_id
         JOIN profiles p ON p.user_id = u.id
         JOIN room_members rm ON rm.room_id = r.id AND rm.user_id = $1
        WHERE f.user_id = $1 AND f.target_type = 'room'
        ORDER BY f.created_at DESC LIMIT 5`,
      [user.id]
    ),
    query<{ friends: string; owned: string; messages: string }>(
      `SELECT
        (SELECT count(*) FROM friendships WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1))::text AS friends,
        (SELECT count(*) FROM rooms WHERE owner_id = $1 AND deleted_at IS NULL)::text AS owned,
        (SELECT count(*) FROM room_messages m JOIN room_members rm ON rm.room_id = m.room_id AND rm.user_id = $1 WHERE m.created_at > now() - interval '7 days' AND m.deleted_at IS NULL)::text AS messages`,
      [user.id]
    ),
  ]);

  const statRow = stats[0];
  const hasAnything = myRooms.length || joinedRooms.length || invitations.length;

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-7 sm:px-6 lg:py-10">
      <section className="mb-7 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold/60">
            <Sparkles size={11} /> {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-wide text-silver sm:text-4xl">
            {user.rpg_name ? <>Bem-vindo, <span className="text-aurora">{user.rpg_name}</span>.</> : <>Bem-vindo, <span className="text-aurora">#{user.username}</span>.</>}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist/55">
            O universo está pronto para o próximo capítulo. Encontre aliados, abra uma sala ou retome uma história.
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-[10px] uppercase tracking-[0.15em] text-mist/35">
          <span><strong className="mr-1 font-display text-lg font-semibold text-violet-200/80">{statRow?.friends ?? 0}</strong> aliados</span>
          <span><strong className="mr-1 font-display text-lg font-semibold text-violet-200/80">{statRow?.owned ?? 0}</strong> salas criadas</span>
          <span><strong className="mr-1 font-display text-lg font-semibold text-violet-200/80">{statRow?.messages ?? 0}</strong> mensagens/semana</span>
        </div>
      </section>

      <section className="mb-9 grid gap-3 sm:grid-cols-2">
        <Link href="/rooms/new" className="group relative overflow-hidden rounded-2xl border border-violet-300/20 bg-gradient-to-br from-[#1a1438]/90 via-[#11152b] to-[#0a0e1b] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-violet-300/35 hover:shadow-glow sm:p-6">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-violet-600/20 blur-3xl transition group-hover:bg-violet-600/30" />
          <div className="relative flex items-center justify-between gap-4">
            <div>
              <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.24em] text-violet-300/60">Dar vida a um mundo</p>
              <h2 className="font-display text-xl font-semibold tracking-wide text-silver sm:text-2xl">CRIAR SALA</h2>
              <p className="mt-1 text-[11px] text-mist/45">Escolha o nome, a capa e quem pode entrar.</p>
            </div>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-violet-300/25 bg-violet-500/15 text-violet-100 transition group-hover:scale-105">
              <Plus size={21} />
            </span>
          </div>
        </Link>
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.075] bg-white/[0.025] p-5 transition duration-300 hover:border-white/15 sm:p-6">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-blue-600/10 blur-3xl" />
          <div className="relative flex items-center justify-between gap-4">
            <div>
              <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.24em] text-mist/35">Encontrar uma história</p>
              <h2 className="font-display text-xl font-semibold tracking-wide text-silver sm:text-2xl">ENTRAR EM UMA SALA</h2>
              <p className="mt-1 text-[11px] text-mist/45">Explore salas públicas ou use um convite.</p>
            </div>
            <JoinRoomButton className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-silver transition hover:bg-white/[0.1]" label="" />
          </div>
        </div>
      </section>

      {!hasAnything && (
        <div className="mb-8 rounded-2xl border border-violet-300/10 bg-violet-500/[0.035] p-5 sm:p-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500/15 text-violet-200"><BookOpenText size={18} /></span>
              <div>
                <p className="font-display text-base text-silver">Seu primeiro capítulo espera por você.</p>
                <p className="mt-0.5 text-xs text-mist/45">Você ainda não participa de nenhuma sala. Que tal começar uma aventura?</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Link href="/rooms/new" className={buttonClass("primary", "text-xs")}>Criar sala</Link>
              <Link href="/explore" className={buttonClass("secondary", "text-xs")}>Explorar <Compass size={13} /></Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-7 lg:grid-cols-3">
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="section-title flex items-center gap-2"><Crown size={16} className="text-gold/70" /> Minhas salas</h2>
            <span className="chip !text-[9px]">{myRooms.length}</span>
          </div>
          {myRooms.length ? (
            <div className="space-y-3">
              {myRooms.slice(0, 4).map((room) => <RoomCard key={room.id} room={room} manage />)}
            </div>
          ) : (
            <EmptyState icon={Crown} title="Nenhuma sala criada" description="Crie seu primeiro mundo e convide outros viajantes para escrevê-lo com você." action={<Link href="/rooms/new" className={buttonClass("secondary", "text-xs")}>Criar sala <Plus size={13} /></Link>} />
          )}
          {myRooms.length > 4 && <Link href="/home?all=owned" className="mt-3 flex items-center justify-center gap-1 text-[11px] text-violet-300/70 hover:text-violet-200">Ver todas <ArrowRight size={12} /></Link>}
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="section-title flex items-center gap-2"><BookOpenText size={16} className="text-violet-300/70" /> Salas privadas</h2>
            {invitations.length > 0 && <span className="chip !text-[9px] text-amber-200/70">{invitations.length} convite{invitations.length > 1 ? "s" : ""}</span>}
          </div>
          {invitations.length > 0 && (
            <div className="mb-3 space-y-2">
              {invitations.map((invite) => (
                <InvitationCard key={invite.id} invitationId={invite.id} roomName={invite.room_name} coverUrl={invite.cover_url} inviter={invite.inviter} />
              ))}
            </div>
          )}
          {privateRooms.length ? (
            <div className="space-y-3">
              {privateRooms.slice(0, 4).map((room) => <RoomCard key={room.id} room={room} manage={room.role === "owner"} />)}
            </div>
          ) : invitations.length === 0 ? (
            <EmptyState icon={BookOpenText} title="Nenhuma sala privada" description="Salas privadas aparecem aqui quando você recebe um convite ou entra por um link secreto." />
          ) : null}
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="section-title flex items-center gap-2"><Users size={16} className="text-ice/70" /> Das quais participo</h2>
            <span className="chip !text-[9px]">{joinedRooms.length}</span>
          </div>
          {joinedRooms.length ? (
            <div className="space-y-3">
              {joinedRooms.slice(0, 4).map((room) => <RoomCard key={room.id} room={room} manage={room.role === "owner"} />)}
            </div>
          ) : (
            <EmptyState icon={Users} title="Você ainda não participa de nenhuma sala" description="Que tal começar uma aventura? Explore salas públicas ou crie a sua." action={<Link href="/explore" className={buttonClass("secondary", "text-xs")}>Explorar salas <Compass size={13} /></Link>} />
          )}
          {joinedRooms.length > 4 && <Link href="/explore" className="mt-3 flex items-center justify-center gap-1 text-[11px] text-violet-300/70 hover:text-violet-200">Ver todas <ArrowRight size={12} /></Link>}
        </section>
      </div>

      {(recent.length > 0 || favorites.length > 0) && (
        <div className="mt-10 grid gap-6 border-t border-white/[0.06] pt-8 lg:grid-cols-2">
          {recent.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-mist/35"><History size={12} /> Salas recentes</div>
              <div className="flex flex-wrap gap-2">
                {recent.map((room) => (
                  <Link key={room.id} href={`/rooms/${room.id}`} className="flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] py-1.5 pl-1.5 pr-3 text-[11px] text-mist/65 transition hover:border-violet-300/20 hover:text-silver">
                    <span className="h-6 w-6 overflow-hidden rounded-full bg-violet-500/10">
                      {room.cover_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={room.cover_url} alt="" className="h-full w-full object-cover" />
                      ) : <span className="grid h-full place-items-center text-[9px]">{room.name.slice(0, 1)}</span>}
                    </span>
                    {room.name}
                  </Link>
                ))}
              </div>
            </section>
          )}
          {favorites.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-mist/35"><Sparkles size={12} /> Favoritas</div>
              <div className="flex flex-wrap gap-2">
                {favorites.map((room) => (
                  <Link key={room.id} href={`/rooms/${room.id}`} className="flex items-center gap-2 rounded-full border border-gold/15 bg-gold/[0.035] py-1.5 pl-1.5 pr-3 text-[11px] text-gold/70 transition hover:border-gold/30 hover:text-gold">
                    <span className="h-6 w-6 overflow-hidden rounded-full bg-gold/10">
                      {room.cover_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={room.cover_url} alt="" className="h-full w-full object-cover" />
                      ) : <span className="grid h-full place-items-center text-[9px]">{room.name.slice(0, 1)}</span>}
                    </span>
                    {room.name}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <p className="mt-10 text-center text-[10px] uppercase tracking-[0.25em] text-mist/20">
        Conta criada em {formatDate(user.created_at)} · ID {user.id.slice(0, 8)}
      </p>
    </div>
  );
}
