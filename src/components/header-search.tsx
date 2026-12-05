"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { StyledTitle } from "@/components/styled-title";
import { apiFetch, postJson } from "@/lib/client";
import type { StyledTitle as Title } from "@/types";

type Result = {
  id: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
  is_friend: boolean;
  request_sent: boolean;
  request_received: boolean;
  titles: Title[];
};

export function HeaderSearch({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const data = await apiFetch<{ results: Result[] }>(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        setResults(data.results);
        setOpen(true);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 260);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "/" && !["INPUT", "TEXTAREA"].includes((event.target as HTMLElement)?.tagName)) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function addFriend(id: string) {
    setPending(id);
    try {
      await postJson("/api/friends", { action: "request", targetId: id });
      toast.success("Solicitação de amizade enviada.");
      setResults((current) => current.map((r) => (r.id === id ? { ...r, request_sent: true } : r)));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
    } finally {
      setPending(null);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setOpen(false);
    onNavigate?.();
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  }

  return (
    <div ref={boxRef} className="relative w-full max-w-2xl">
      <form onSubmit={submit} role="search">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => query.trim().length >= 2 && setOpen(true)}
            placeholder="Pesquisar por nome, ID ou nome de RPG..."
            aria-label="Pesquisar usuários"
            className="w-full rounded-full border border-white/[0.075] bg-white/[0.035] py-2.5 pl-10 pr-16 text-xs text-silver placeholder:text-mist/35 transition focus:border-violet-300/25 focus:bg-white/[0.05] focus:outline-none focus:ring-4 focus:ring-violet-500/[0.06] sm:text-[13px]"
          />
          <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {query && (
              <button type="button" onClick={() => { setQuery(""); setResults([]); inputRef.current?.focus(); }} aria-label="Limpar busca" className="rounded-full p-1 text-mist/35 hover:text-silver">
                <X size={13} />
              </button>
            )}
            <kbd className="hidden rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-mist/35 sm:block">/</kbd>
          </div>
        </div>
      </form>

      {open && query.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f1d]/98 shadow-[0_30px_80px_-20px_rgba(0,0,0,1)] backdrop-blur-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
            <span className="text-[10px] uppercase tracking-[0.18em] text-mist/40">Viajantes encontrados</span>
            {loading && <Loader2 size={13} className="animate-spin text-violet-300" />}
          </div>
          <div className="max-h-[420px] overflow-y-auto p-2">
            {!loading && results.length === 0 && (
              <p className="px-3 py-8 text-center text-xs text-mist/45">Nenhum viajante encontrado com esse nome.</p>
            )}
            {results.map((result) => (
              <div key={result.id} className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition hover:bg-white/[0.04]">
                <Link href={`/profile/${result.username}`} onClick={() => { setOpen(false); onNavigate?.(); }} className="shrink-0">
                  <Avatar
                    username={result.username}
                    src={result.avatar_url}
                    frameClass={result.frame_css_class}
                    frameImage={result.frame_image_url}
                    position={result.avatar_framing}
                    presence={result.presence}
                    size="sm"
                  />
                </Link>
                <Link href={`/profile/${result.username}`} onClick={() => { setOpen(false); onNavigate?.(); }} className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-silver">#{result.username}</p>
                  {result.rpg_name && <p className="truncate text-[11px] text-mist/50">{result.rpg_name}</p>}
                  {result.titles.length > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      {result.titles.slice(0, 2).map((title) => (
                        <StyledTitle key={title.user_title_id} title={title} className="text-[11px] !text-[11px]" />
                      ))}
                    </div>
                  )}
                </Link>
                {result.is_friend ? (
                  <span className="chip shrink-0 !text-[9px] text-emerald-300/70">Aliado</span>
                ) : result.request_sent ? (
                  <span className="chip shrink-0 !text-[9px]">Enviado</span>
                ) : (
                  <button
                    onClick={() => addFriend(result.id)}
                    disabled={pending === result.id}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-violet-300/20 bg-violet-500/10 text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-50"
                    aria-label={`Adicionar ${result.username}`}
                    title="Adicionar aos amigos"
                  >
                    {pending === result.id ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
                  </button>
                )}
              </div>
            ))}
          </div>
          {results.length > 0 && (
            <button onClick={submit as unknown as () => void} className="w-full border-t border-white/[0.06] px-4 py-3 text-left text-[11px] text-violet-300/80 transition hover:bg-white/[0.03]">
              Ver todos os resultados para “{query.trim()}”
            </button>
          )}
        </div>
      )}
    </div>
  );
}
