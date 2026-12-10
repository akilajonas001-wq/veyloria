"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Search, X } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";

export type PickUser = {
  id: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
};

export function UserPicker({
  selected,
  onToggle,
  excludeIds = [],
  placeholder = "Buscar por nome ou personagem...",
  autoFocus = false,
}: {
  selected: PickUser[];
  onToggle: (user: PickUser) => void;
  excludeIds?: string[];
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickUser[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 1) {
      setResults([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await apiFetch<{ results: PickUser[] }>(`/api/search?q=${encodeURIComponent(term)}`);
        if (active) setResults(data.results);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q]);

  const excluded = new Set(excludeIds);
  const selectedIds = new Set(selected.map((user) => user.id));
  const visible = results.filter((user) => !excluded.has(user.id));

  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((user) => (
            <span
              key={user.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/20 bg-violet-500/[0.09] py-1 pl-1 pr-2 text-[11px] text-violet-100"
            >
              <Avatar reserve="right" username={user.username} src={user.avatar_url} size="xs" />
              #{user.username}
              <button type="button" onClick={() => onToggle(user)} aria-label={`Remover ${user.username}`} className="text-violet-200/60 hover:text-white">
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist/35" />
        <input
          ref={inputRef}
          value={q}
          onChange={(event) => setQ(event.target.value)}
          className="field !pl-9"
          placeholder={placeholder}
          aria-label="Buscar viajantes"
        />
        {loading && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-violet-300" />}
      </div>

      {q.trim().length > 0 && (
        <div className="max-h-56 overflow-y-auto rounded-xl border border-white/[0.07] bg-[#080c17]">
          {visible.length === 0 ? (
            <p className="px-4 py-6 text-center text-[11px] text-mist/40">
              {loading ? "Buscando viajantes..." : "Nenhum viajante encontrado."}
            </p>
          ) : (
            visible.map((user) => {
              const isSelected = selectedIds.has(user.id);
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => onToggle(user)}
                  className={cn(
                    "flex w-full items-center gap-3 border-b border-white/[0.04] px-3 py-2.5 text-left transition last:border-0",
                    isSelected ? "bg-violet-500/[0.1]" : "hover:bg-white/[0.035]"
                  )}
                >
                  <Avatar
                    reserve="right"
                    username={user.username}
                    src={user.avatar_url}
                    frameClass={user.frame_css_class}
                    frameImage={user.frame_image_url}
                    position={user.avatar_framing}
                    presence={user.presence}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-silver">#{user.username}</span>
                    {user.rpg_name && <span className="block truncate text-[10px] text-mist/45">{user.rpg_name}</span>}
                  </span>
                  <span className={cn("grid h-6 w-6 place-items-center rounded-full border", isSelected ? "border-violet-300/40 bg-violet-500 text-white" : "border-white/10 text-transparent")}>
                    <Check size={12} />
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
