import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Link2, SearchX } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { isBanned } from "@/lib/permissions";
import { InviteLanding, type InviteRoom } from "@/components/rooms/invite-landing";
import { buttonClass } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const room = await one<{ name: string }>(
    "SELECT name FROM rooms WHERE (invite_code = $1 OR upper(public_id) = upper($1)) AND deleted_at IS NULL LIMIT 1",
    [decodeURIComponent(code)]
  );
  return { title: room?.name ? `Convite · ${room.name}` : "Convite" };
}

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const viewer = await requireUser();
  const { code: rawCode } = await params;
  const code = decodeURIComponent(rawCode);

  const room = await one<
    InviteRoom & { id: string; invite_code: string; is_private: boolean }
  >(
    `SELECT r.id, r.invite_code, r.name, r.description, r.cover_url, r.is_private, r.join_policy,
            r.created_at, u.username AS owner_username,
            (SELECT count(*) FROM room_members rm WHERE rm.room_id = r.id)::int AS member_count
       FROM rooms r
       JOIN users u ON u.id = r.owner_id
      WHERE (r.invite_code = $1 OR upper(r.public_id) = upper($1))
        AND r.deleted_at IS NULL
      LIMIT 1`,
    [code]
  );

  if (!room) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-white/[0.07] bg-[#0a0e1b] p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-mist/40">
            <SearchX size={22} />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-silver">Convite inválido ou expirado</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-mist/50">
            Não encontramos uma sala para este código. Confira o link ou peça um novo convite a quem o enviou.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/explore" className={buttonClass("primary", "text-xs")}>Explorar salas</Link>
            <Link href="/home" className={buttonClass("ghost", "text-xs")}>Voltar ao início</Link>
          </div>
        </div>
      </div>
    );
  }

  const membership = await one<{ role: string }>(
    "SELECT role FROM room_members WHERE room_id = $1 AND user_id = $2",
    [room.id, viewer.id]
  );
  if (membership) redirect(`/rooms/${room.id}`);

  const authorizedByCode = room.invite_code === code;
  if (room.is_private && !authorizedByCode) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-white/[0.07] bg-[#0a0e1b] p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-amber-300/15 bg-amber-400/[0.05] text-amber-200/60">
            <Link2 size={22} />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-silver">Esta sala é privada</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-mist/50">
            O código informado identifica a sala, mas não é um link de convite válido. Peça ao proprietário um convite direto.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/explore" className={buttonClass("primary", "text-xs")}>Explorar salas</Link>
            <Link href="/home" className={buttonClass("ghost", "text-xs")}>Voltar ao início</Link>
          </div>
        </div>
      </div>
    );
  }

  const ban = await isBanned(room.id, viewer.id);
  const pending = await one<{ id: string }>(
    "SELECT id FROM room_join_requests WHERE room_id = $1 AND user_id = $2 AND status = 'pending'",
    [room.id, viewer.id]
  );

  return (
    <InviteLanding
      room={{
        ...room,
        created_at: new Date(room.created_at).toISOString(),
      }}
      code={code}
      banned={Boolean(ban)}
      pending={Boolean(pending)}
    />
  );
}
