"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { TitleRow } from "@/components/styled-title";
import { postJson } from "@/lib/client";
import { formatDate, getPresenceLabel } from "@/lib/utils";
import type { StyledTitle } from "@/types";

export type SearchUser = {
  id: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
  created_at: string;
};

export function SearchUserCard({ user, titles }: { user: SearchUser; titles: StyledTitle[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function message() {
    setBusy(true);
    try {
      const data = await postJson<{ conversationId: string }>("/api/conversations", { mode: "dm", userId: user.id });
      router.push(`/messages/${data.conversationId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível abrir a conversa.");
      setBusy(false);
    }
  }

  return (
    <article className="soft-panel flex items-start gap-3 p-4">
      <Link href={`/profile/${user.username}`} className="shrink-0">
        <Avatar
          reserve="right"
          username={user.username}
          src={user.avatar_url}
          frameClass={user.frame_css_class}
          frameImage={user.frame_image_url}
          position={user.avatar_framing}
          presence={user.presence}
          size="md"
        />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/profile/${user.username}`} className="block truncate text-sm font-semibold text-silver hover:text-violet-200">
          #{user.username}
        </Link>
        <p className="truncate text-[11px] text-mist/45">{user.rpg_name || "Viajante de Veyloria"}</p>
        {titles.length > 0 && <TitleRow titles={titles} className="mt-1" max={2} />}
        <p className="mt-1 text-[9px] text-mist/25">
          {getPresenceLabel(user.presence)} · desde {formatDate(user.created_at)}
        </p>
      </div>
      <button
        onClick={message}
        disabled={busy}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-violet-300/20 bg-violet-500/[0.08] px-3 py-1.5 text-[10px] font-semibold text-violet-200 transition hover:bg-violet-500/15 disabled:opacity-50"
      >
        {busy ? <Loader2 size={11} className="animate-spin" /> : <MessageCircle size={11} />} Conversar
      </button>
    </article>
  );
}
