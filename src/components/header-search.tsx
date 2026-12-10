"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, CornerDownLeft, Loader2, Plus, Search, SearchX, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { StyledTitle } from "@/components/styled-title";
import { apiFetch, postJson } from "@/lib/client";
import { cn } from "@/lib/utils";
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

const LIST_ID = "header-search-results";

function searchTerm(value: string) {
  return value.trim().replace(/^[#@]+/, "");
}

function Highlighted({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const index = text.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-[3px] bg-violet-400/25 px-[2px] text-violet-100">{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  );
}

export function HeaderSearch({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const term = searchTerm(query);
  const showPanel = open && term.length >= 2;

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    if (term.length < 2) {
      setResults([]);
      setLoading(false);
      setOpen(false);
      return;
    }
    setLoading(true);
    setActive(-1);
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const data = await apiFetch<{ results: Result[] }>(`/api/search?q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
        });
        setResults(data.results);
        setOpen(true);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [term]);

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

  useEffect(() => {
    if (active < 0) return;
    const option = listRef.current?.querySelector<HTMLElement>(`[data-option-index="${active}"]`);
    option?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function goToProfile(result: Result) {
    setOpen(false);
    onNavigate?.();
    router.push(`/profile/${result.username}`);
  }

  function openAllResults() {
    if (!term) return;
    setOpen(false);
    onNavigate?.();
    router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!showPanel) return;
    const total = results.length;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (total === 0) return;
      setActive((current) => (current + 1) % total);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (total === 0) return;
      setActive((current) => (current <= 0 ? total - 1 : current - 1));
    } else if (event.key === "Enter" && active >= 0 && results[active]) {
      event.preventDefault();
      goToProfile(results[active]);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    openAllResults();
  }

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

  return (
    <div ref={boxRef} className="relative w-full max-w-2xl">
      <form onSubmit={submit} role="search">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist/35" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => term.length >= 2 && setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Pesquisar por nome, ID ou nome de RPG..."
            aria-label="Pesquisar usuários"
            role="combobox"
            aria-expanded={showPanel}
            aria-controls={LIST_ID}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `header-search-option-${active}` : undefined}
            className="w-full rounded-full border border-white/[0.075] bg-white/[0.035] py-2.5 pl-10 pr-16 text-xs text-silver placeholder:text-mist/35 transition focus:border-violet-300/25 focus:bg-white/[0.05] focus:outline-none focus:ring-4 focus:ring-violet-500/[0.06] sm:text-[13px]"
          />
          <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {loading ? (
              <Loader2 size={14} className="animate-spin text-violet-300/80" />
            ) : query ? (
              <button type="button" onClick={() => { setQuery(""); setResults([]); setOpen(false); inputRef.current?.focus(); }} aria-label="Limpar busca" className="rounded-full p-1 text-mist/35 hover:text-silver">
                <X size={13} />
              </button>
            ) : null}
            <kbd className="hidden rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-mist/35 sm:block">/</kbd>
          </div>
        </div>
      </form>

      {showPanel && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0a0e1b] shadow-[0_30px_90px_-15px_rgba(0,0,0,1)]">
          <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.02] px-4 py-2.5">
            <span className="text-[10px] uppercase tracking-[0.18em] text-mist/45">
              {loading ? "Buscando viajantes..." : "Viajantes encontrados"}
            </span>
            {!loading && results.length > 0 && (
              <span className="text-[10px] text-mist/30">{results.length} {results.length === 1 ? "resultado" : "resultados"}</span>
            )}
          </div>

          <div ref={listRef} id={LIST_ID} role="listbox" aria-label="Resultados da busca de viajantes" className="max-h-[420px] space-y-1 overflow-y-auto p-1.5">
            {loading && results.length === 0 && (
              <div className="space-y-1">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex animate-pulse items-center gap-3 rounded-xl px-2.5 py-2.5">
                    <span className="h-9 w-9 shrink-0 rounded-full bg-white/[0.06]" />
                    <span className="flex-1 space-y-1.5">
                      <span className="block h-2.5 w-28 rounded bg-white/[0.07]" />
                      <span className="block h-2 w-20 rounded bg-white/[0.05]" />
                    </span>
                  </div>
                ))}
              </div>
            )}

            {!loading && results.length === 0 && (
              <div className="px-4 py-8 text-center">
                <SearchX size={22} className="mx-auto mb-2 text-mist/25" />
                <p className="text-xs text-mist/55">Nenhum viajante encontrado para “{term}”.</p>
                <p className="mt-1 text-[10px] text-mist/30">Tente outro nome, ID ou nome de RPG.</p>
                <button
                  type="button"
                  onClick={openAllResults}
                  className="mt-3 rounded-full border border-violet-300/20 bg-violet-500/[0.08] px-3 py-1.5 text-[10px] font-semibold text-violet-200 transition hover:bg-violet-500/15"
                >
                  Buscar “{term}” na página completa
                </button>
              </div>
            )}

            {results.map((result, index) => {
              const isActive = active === index;
              return (
                <div
                  key={result.id}
                  id={`header-search-option-${index}`}
                  role="option"
                  aria-selected={isActive}
                  data-option-index={index}
                  onMouseEnter={() => setActive(index)}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition",
                    isActive ? "bg-violet-500/[0.13] ring-1 ring-inset ring-violet-300/20" : "hover:bg-white/[0.045]"
                  )}
                >
                  <Link
                    href={`/profile/${result.username}`}
                    onClick={() => { setOpen(false); onNavigate?.(); }}
                    tabIndex={-1}
                    aria-label={`Abrir perfil de #${result.username}`}
                    className="absolute inset-0 z-0 rounded-xl focus:outline-none"
                  />
                  <Avatar
                    reserve="right"
                    username={result.username}
                    src={result.avatar_url}
                    frameClass={result.frame_css_class}
                    frameImage={result.frame_image_url}
                    position={result.avatar_framing}
                    presence={result.presence}
                    size="sm"
                    className="pointer-events-none relative z-10"
                  />
                  <div className="pointer-events-none relative z-10 min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-silver">
                      #<Highlighted text={result.username} term={term} />
                    </p>
                    {result.rpg_name && (
                      <p className="truncate text-[11px] text-mist/50">
                        <Highlighted text={result.rpg_name} term={term} />
                      </p>
                    )}
                    {result.titles.length > 0 && (
                      <div className="mt-0.5 flex flex-wrap gap-1.5">
                        {result.titles.slice(0, 2).map((title) => (
                          <StyledTitle key={title.user_title_id} title={title} className="text-[11px] !text-[11px]" />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="relative z-10 shrink-0">
                    {result.is_friend ? (
                      <span className="chip !text-[9px] text-emerald-300/70">Aliado</span>
                    ) : result.request_sent ? (
                      <span className="chip !text-[9px]">Enviado</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addFriend(result.id)}
                        disabled={pending === result.id}
                        className="grid h-8 w-8 place-items-center rounded-full border border-violet-300/20 bg-violet-500/10 text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-50"
                        aria-label={`Adicionar ${result.username}`}
                        title="Adicionar aos amigos"
                      >
                        {pending === result.id ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {results.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-white/[0.015] px-4 py-2.5">
              <button
                type="button"
                onClick={openAllResults}
                className="truncate text-left text-[11px] font-medium text-violet-300/85 transition hover:text-violet-200"
              >
                Ver todos os resultados para “{term}”
              </button>
              <span className="hidden shrink-0 items-center gap-2 text-[9px] text-mist/30 sm:flex">
                <span className="flex items-center gap-0.5"><kbd className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5"><ArrowUp size={8} /></kbd><kbd className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5"><ArrowDown size={8} /></kbd> navegar</span>
                <span className="flex items-center gap-0.5"><kbd className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5"><CornerDownLeft size={8} /></kbd> abrir</span>
                <span className="flex items-center gap-0.5"><kbd className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5">esc</kbd> fechar</span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
