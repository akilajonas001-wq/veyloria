"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";
import { cn } from "@/lib/utils";

export function ProfileLikeButton({
  targetUserId,
  liked,
  count,
}: {
  targetUserId: string;
  liked: boolean;
  count: number;
}) {
  const router = useRouter();
  const [state, setState] = useState({ liked, count });
  const [loading, setLoading] = useState(false);

  async function toggle() {
    setLoading(true);
    try {
      const data = await postJson<{ liked: boolean; likeCount: number }>("/api/profile/like", { targetUserId });
      setState({ liked: data.liked, count: data.likeCount });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível curtir o perfil.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={loading}
      className={cn(
        "inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition",
        state.liked
          ? "border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/15"
          : "border-white/10 bg-white/[0.045] text-silver hover:border-rose-300/25 hover:bg-rose-500/[0.06]"
      )}
      aria-pressed={state.liked}
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : <Heart size={15} fill={state.liked ? "currentColor" : "none"} />}
      {state.liked ? "Curtido" : "Curtir perfil"}
      <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[10px] font-bold">{state.count}</span>
    </button>
  );
}
