"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Crown, Dices, Loader2, Pencil, Plus, Search, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { StyledTitle } from "@/components/styled-title";
import { ProfileTitleShowcase } from "@/components/profile/profile-title-showcase";
import { postJson } from "@/lib/client";
import { cn } from "@/lib/utils";
import {
  DEFAULT_TITLE_STYLE,
  TITLE_COLORS,
  TITLE_EFFECT_GROUPS,
  TITLE_EFFECTS,
  TITLE_FONTS,
  TITLE_FONT_CATEGORIES,
  TITLE_PRESETS,
  titleEffectLabel,
  type TitleStyle,
} from "@/lib/titles";
import { titleEffectClass, titleInlineStyle } from "@/lib/title-style";

export type OwnedTitle = {
  userTitleId: string;
  titleId: string;
  text: string;
  style: TitleStyle;
  equipped: boolean;
  hidden: boolean;
  isOfficial: boolean;
  canEdit: boolean;
  canRevoke: boolean;
};

function titleSignature(titles: OwnedTitle[]) {
  return titles
    .map((t) => `${t.userTitleId}:${t.titleId}:${t.text}:${t.equipped}:${t.hidden}:${t.style.color}:${t.style.font}:${t.style.effect}:${t.style.size}`)
    .join("|");
}

export function TitleManager({
  ownerId,
  ownerUsername,
  ownerName,
  isSelf,
  canGrant,
  roomId,
  titles: initialTitles,
}: {
  ownerId: string;
  ownerUsername: string;
  /** Nome exibido na prévia, para o editor mostrar o perfil de verdade. */
  ownerName?: string;
  isSelf: boolean;
  canGrant: boolean;
  roomId?: string;
  titles: OwnedTitle[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [titles, setTitles] = useState(initialTitles);
  const [editing, setEditing] = useState<OwnedTitle | null>(null);
  const [text, setText] = useState("");
  const [style, setStyle] = useState<TitleStyle>(DEFAULT_TITLE_STYLE);
  const [reusable, setReusable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<OwnedTitle | null>(null);
  const [fontCategory, setFontCategory] = useState<string>("Todas");
  const [fontQuery, setFontQuery] = useState("");

  // Mantém a lista local sincronizada quando o servidor devolve dados novos
  // (era o motivo de um título recém-criado não aparecer para ser removido).
  const signature = useMemo(() => titleSignature(initialTitles), [initialTitles]);
  const latestTitles = useRef(initialTitles);
  latestTitles.current = initialTitles;
  useEffect(() => {
    setTitles(latestTitles.current);
  }, [signature]);

  const selectedFont = useMemo(() => TITLE_FONTS.find((font) => font.family === style.font) ?? TITLE_FONTS[0], [style.font]);
  const fonts = useMemo(() => {
    const base = fontCategory === "Todas" ? TITLE_FONTS : TITLE_FONTS.filter((font) => font.category === fontCategory);
    const query = fontQuery.trim().toLowerCase();
    return query ? base.filter((font) => font.label.toLowerCase().includes(query)) : base;
  }, [fontCategory, fontQuery]);
  const canManage = canGrant;
  const sampleText = text.trim();
  const effectSample = sampleText ? (sampleText.length > 10 ? `${sampleText.slice(0, 10)}…` : sampleText) : "Veyloria";
  const presetSample = sampleText ? (sampleText.length > 18 ? `${sampleText.slice(0, 18)}…` : sampleText) : null;
  const equippedCount = titles.filter((title) => title.equipped).length;
  const previewTitle = {
    id: "preview",
    text: sampleText || "Seu título",
    style,
  };

  function resetEditor() {
    setEditing(null);
    setText("");
    setStyle(DEFAULT_TITLE_STYLE);
    setReusable(false);
    setFontCategory("Todas");
    setFontQuery("");
  }

  /** Sorteia um combo pronto e uma cor; útil para destravar a criatividade. */
  function randomizeStyle() {
    const preset = TITLE_PRESETS[Math.floor(Math.random() * TITLE_PRESETS.length)];
    const color = TITLE_COLORS[Math.floor(Math.random() * TITLE_COLORS.length)];
    setStyle((current) => ({ ...current, font: preset.font, effect: preset.effect, color }));
    toast.success(`Combinação “${preset.name}” aplicada.`);
  }

  function startEdit(title: OwnedTitle) {
    setEditing(title);
    setText(title.text);
    setStyle(title.style);
    setReusable(false);
    setFontCategory("Todas");
    setFontQuery("");
  }

  async function save() {
    if (!text.trim()) return;
    setLoading(true);
    try {
      if (editing) {
        await postJson("/api/titles", { action: "update", titleId: editing.titleId, text, style });
        setTitles((current) => current.map((item) => item.titleId === editing.titleId ? { ...item, text, style } : item));
        toast.success("Título atualizado.");
      } else {
        const autoEquip = isSelf && equippedCount < 5;
        const created = await postJson<{ titleId: string; userTitleId: string; equipped?: boolean }>("/api/titles", {
          action: "create",
          targetUserId: ownerId,
          roomId,
          text,
          style,
          reusable,
        });
        // O servidor decide se o título nasce equipado (limite de 5); usar a
        // resposta evita a lista local divergir do banco.
        const becameEquipped = created?.equipped ?? autoEquip;
        if (created?.userTitleId) {
          setTitles((current) => [
            ...current,
            {
              userTitleId: created.userTitleId,
              titleId: created.titleId,
              text,
              style,
              equipped: becameEquipped,
              hidden: false,
              isOfficial: canManage,
              canEdit: canManage,
              canRevoke: canManage || isSelf,
            },
          ]);
        }
        toast.success(
          isSelf
            ? becameEquipped
              ? "Título criado e equipado."
              : "Título criado. Você já exibe 5 títulos; desequipe um para usar este."
            : `Título concedido a #${ownerUsername}.`
        );
      }
      resetEditor();
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o título.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleEquip(title: OwnedTitle) {
    setBusy(title.userTitleId);
    try {
      const action = title.equipped ? "unequip" : "equip";
      await postJson("/api/titles", { action, userTitleId: title.userTitleId });
      setTitles((current) => current.map((item) => item.userTitleId === title.userTitleId ? { ...item, equipped: !title.equipped, hidden: action === "equip" ? false : item.hidden } : item));
      toast.success(title.equipped ? "Título desequipado." : "Título equipado.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar o título.");
    } finally {
      setBusy(null);
    }
  }

  async function removeTitle() {
    if (!confirmRemove) return;
    setBusy(confirmRemove.userTitleId);
    try {
      const action = confirmRemove.canRevoke && !isSelf ? "revoke" : "remove";
      await postJson("/api/titles", { action, userTitleId: confirmRemove.userTitleId });
      setTitles((current) => current.filter((item) => item.userTitleId !== confirmRemove.userTitleId));
      setConfirmRemove(null);
      toast.success(action === "revoke" ? "Título revogado." : "Título removido.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {(canManage || titles.length > 0) && (
        <button
          onClick={() => { resetEditor(); setOpen(true); }}
          className={cn(
            "group relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border px-3.5 py-1.5 text-[10px] font-semibold transition",
            canManage
              ? isSelf
                ? "border-violet-300/25 bg-gradient-to-r from-violet-500/15 via-fuchsia-500/10 to-sky-500/15 text-violet-100 shadow-[0_0_18px_-6px_rgba(167,139,250,.55)] hover:border-violet-300/50 hover:shadow-[0_0_22px_-4px_rgba(167,139,250,.8)]"
                : "border-gold/25 bg-gradient-to-r from-gold/15 via-amber-500/10 to-orange-500/10 text-gold shadow-[0_0_18px_-6px_rgba(216,181,106,.55)] hover:border-gold/50"
              : "border-white/10 bg-white/[0.03] text-mist/60 hover:text-silver"
          )}
        >
          <Plus size={11} /> {canManage ? (isSelf ? "Novo título" : "Conceder título") : "Gerenciar títulos"}
        </button>
      )}

      <Modal
        open={open}
        onClose={() => { setOpen(false); resetEditor(); }}
        title={editing ? "Editar título" : canManage ? (isSelf ? "Criar título" : "Conceder título") : "Seus títulos"}
        description={
          canManage
            ? isSelf
              ? "Sua identidade, escrita do seu jeito. Até 5 títulos podem ficar equipados."
              : `Este título será concedido a #${ownerUsername}.`
            : "Equipe ou remova os títulos que recebeu da administração. Apenas o dono e os administradores podem criar ou editar títulos."
        }
        size="xl"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { setOpen(false); resetEditor(); }}>Fechar</Button>
            {canManage && (
              <Button onClick={save} disabled={loading || !text.trim()}>
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Crown size={14} />}
                {loading ? "Salvando..." : editing ? "Salvar alterações" : "Criar título"}
              </Button>
            )}
          </div>
        }
      >
        {canManage && (
          <div className="grid gap-6 lg:grid-cols-[1.12fr_.88fr]">
            <div className="space-y-5">
              <div>
                <label className="field-label">Texto do título</label>
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                      event.preventDefault();
                      void save();
                    }
                  }}
                  maxLength={60}
                  autoFocus
                  className="field font-accent text-lg"
                  placeholder="Ex.: Guardião Celestial"
                />
                <p className="mt-1 flex justify-between text-[9px] text-mist/25">
                  <span className="hidden sm:inline">Ctrl/⌘ + Enter salva</span>
                  <span className="ml-auto">{text.length}/60</span>
                </p>
              </div>

              {isSelf && !editing && equippedCount >= 5 && (
                <p className="flex items-start gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-2.5 py-2 text-[10px] leading-relaxed text-amber-100/70">
                  <Crown size={11} className="mt-0.5 shrink-0" />
                  Você já exibe 5 títulos. O novo título será criado desequipado — desequipe um para destacá-lo no perfil.
                </p>
              )}

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="field-label !mb-0">Combos prontos</span>
                  <button
                    type="button"
                    onClick={randomizeStyle}
                    className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.025] px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-mist/45 transition hover:border-violet-300/30 hover:text-violet-100"
                  >
                    <Dices size={10} /> Surpreenda-me
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TITLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, font: preset.font, effect: preset.effect, color: preset.color }))}
                      className="rounded-full border border-white/[0.07] bg-white/[0.02] px-2.5 py-1 transition hover:border-violet-300/30 hover:bg-violet-500/[0.07]"
                    >
                      <span
                        className={cn("styled-title title-sample-frozen text-[11px]", titleEffectClass(preset.effect))}
                        style={{ ...titleInlineStyle(preset), fontSize: 11 }}
                      >
                        {presetSample ?? preset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="field-label">Fonte · {selectedFont.category}</span>
                <div className="mb-2 flex flex-wrap gap-1">
                  {["Todas", ...TITLE_FONT_CATEGORIES].map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setFontCategory(category)}
                      className={cn(
                        "rounded-full px-2 py-1 text-[9px] font-semibold uppercase tracking-wider transition",
                        fontCategory === category ? "bg-violet-500/20 text-violet-100" : "text-mist/35 hover:bg-white/[0.04] hover:text-silver"
                      )}
                    >
                      {category}
                    </button>
                  ))}
                </div>
                <div className="relative mb-2">
                  <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-mist/30" />
                  <input
                    value={fontQuery}
                    onChange={(event) => setFontQuery(event.target.value)}
                    placeholder="Buscar fonte..."
                    aria-label="Buscar fonte"
                    className="field !py-1.5 !pl-8 !pr-8 !text-[11px]"
                  />
                  {fontQuery && (
                    <button
                      type="button"
                      onClick={() => setFontQuery("")}
                      aria-label="Limpar busca"
                      className="absolute right-1.5 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full text-mist/35 transition hover:bg-white/[0.06] hover:text-silver"
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
                <div className="grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-white/[0.06] bg-white/[0.015] p-2 sm:grid-cols-3">
                  {fonts.map((font) => (
                    <button
                      key={font.family}
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, font: font.family }))}
                      className={cn(
                        "rounded-lg border px-2 py-2 text-left text-[12px] leading-tight transition",
                        style.font === font.family
                          ? "border-violet-300/35 bg-violet-500/15 text-violet-100 shadow-[inset_0_0_14px_rgba(139,92,246,.18)]"
                          : "border-transparent text-mist/55 hover:bg-white/[0.04] hover:text-silver"
                      )}
                      style={{ fontFamily: font.stack }}
                    >
                      {font.label}
                    </button>
                  ))}
                  {fonts.length === 0 && (
                    <p className="col-span-full px-2 py-6 text-center text-[11px] text-mist/35">
                      Nenhuma fonte encontrada para “{fontQuery}”.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <span className="field-label">Cor</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {TITLE_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, color }))}
                      className={cn("h-6 w-6 rounded-full border-2 transition hover:scale-110", style.color === color ? "border-white shadow-[0_0_12px_rgba(255,255,255,.35)]" : "border-transparent")}
                      style={{ background: color }}
                      aria-label={`Cor ${color}`}
                    />
                  ))}
                  <label className="relative ml-1 grid h-6 w-6 cursor-pointer place-items-center rounded-full border border-white/20 bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title="Cor personalizada">
                    <input type="color" value={style.color} onChange={(e) => setStyle((s) => ({ ...s, color: e.target.value }))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                  </label>
                  <span className="font-mono text-[10px] text-mist/35">{style.color}</span>
                </div>
              </div>

              <div>
                <span className="field-label">Efeito visual</span>
                <div className="space-y-2.5">
                  {TITLE_EFFECT_GROUPS.map((group) => (
                    <div key={group}>
                      <p className="mb-1 text-[8px] font-semibold uppercase tracking-[0.2em] text-mist/25">{group}</p>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {TITLE_EFFECTS.filter((effect) => effect.group === group).map((effect) => (
                          <button
                            key={effect.value}
                            type="button"
                            onClick={() => setStyle((s) => ({ ...s, effect: effect.value }))}
                            data-active={style.effect === effect.value}
                            className={cn(
                              "group/effect rounded-lg border px-2 py-2 text-center transition",
                              style.effect === effect.value
                                ? "border-violet-300/40 bg-violet-500/10"
                                : "border-white/[0.07] bg-white/[0.015] hover:border-white/15"
                            )}
                          >
                            <span
                              className={cn("styled-title title-sample-frozen justify-center text-[13px]", titleEffectClass(effect.value))}
                              style={{ ...titleInlineStyle(style), fontSize: 13 }}
                            >
                              {effectSample}
                            </span>
                            <span className="mt-0.5 block text-[8px] uppercase tracking-wider text-mist/35">{effect.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between"><span className="field-label">Tamanho</span><span className="text-[10px] text-mist/35">{style.size}px</span></div>
                <input type="range" min={12} max={32} value={style.size} onChange={(e) => setStyle((s) => ({ ...s, size: Number(e.target.value) }))} className="w-full accent-violet-500" />
              </div>

              {!isSelf && (
                <label className="flex items-center gap-2 text-[11px] text-mist/55">
                  <input type="checkbox" checked={reusable} onChange={(e) => setReusable(e.target.checked)} className="accent-violet-500" />
                  Permitir que este título seja reutilizado em outros perfis
                </label>
              )}
            </div>

            <div className="space-y-4">
              <div className="sticky top-0">
                <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-mist/35"><Sparkles size={11} className="text-gold/70" /> Prévia em tempo real</div>
                <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#070a14]">
                  <div className="relative h-16 overflow-hidden bg-gradient-to-br from-[#241a52] via-[#131a37] to-[#0a0e1b]">
                    <div className="pointer-events-none absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_18%_28%,#fff_0_1px,transparent_1.3px),radial-gradient(circle_at_72%_58%,#c4b5fd_0_1px,transparent_1.3px),radial-gradient(circle_at_44%_80%,#7dd3fc_0_1px,transparent_1.3px)] [background-size:110px_110px,150px_150px,180px_180px]" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#070a14] to-transparent" />
                  </div>
                  <div className="relative px-4 pb-4">
                    <div className="-mt-5 flex items-center gap-2.5">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/15 bg-[#0b0f1d] font-display text-sm text-mist/60">
                        {(ownerName || ownerUsername).trim().charAt(0).toUpperCase() || "V"}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-display text-sm text-silver">{ownerName || `#${ownerUsername}`}</span>
                        <span className="block text-[9px] text-mist/35">Assim aparece no perfil</span>
                      </span>
                    </div>
                    <div className="mt-3">
                      <ProfileTitleShowcase titles={[previewTitle]} primaryOnly />
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between text-[9px] uppercase tracking-wider text-mist/30">
                  <span>{selectedFont.label}</span>
                  <span>{titleEffectLabel(style.effect)}</span>
                  <span>{style.size}px</span>
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-3">
                <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-mist/35"><Wand2 size={11} /> Dica</p>
                <p className="text-[10px] leading-relaxed text-mist/35">Use os combos prontos para começar. Fontes finas combinam com brilho; fontes pesadas ficam melhores em neon, ouro e cromado.</p>
              </div>
            </div>
          </div>
        )}

        {titles.length > 0 && (
          <div className="mt-6 border-t border-white/[0.06] pt-5">
            <h3 className="mb-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-mist/35">
              <span>Títulos neste perfil</span>
              <span className="text-mist/25">{equippedCount}/5 em uso · {titles.length} total</span>
            </h3>
            <div className="space-y-2">
              {titles.map((title) => {
                const atLimit = isSelf && !title.equipped && equippedCount >= 5;
                return (
                  <div key={title.userTitleId} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <StyledTitle title={{ id: title.titleId, user_title_id: title.userTitleId, text: title.text, style: title.style }} />
                    <div className="ml-auto flex items-center gap-1.5">
                      {title.isOfficial && <span className="chip !text-[8px] text-gold/60">Oficial</span>}
                      {title.equipped && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-1 text-[8px] font-semibold uppercase tracking-wider text-emerald-300/80">
                          <Check size={9} /> Equipado
                        </span>
                      )}
                      {isSelf && (
                        <button
                          onClick={() => toggleEquip(title)}
                          disabled={busy === title.userTitleId || atLimit}
                          title={atLimit ? "Você já exibe 5 títulos. Desequipe um para usar outro." : undefined}
                          className={cn(
                            "rounded-full px-2 py-1 text-[9px] font-semibold transition",
                            title.equipped ? "bg-violet-500/15 text-violet-200" : "bg-white/[0.04] text-mist/50 hover:text-silver",
                            atLimit && "cursor-not-allowed opacity-40 hover:text-mist/50"
                          )}
                        >
                          {busy === title.userTitleId ? "..." : title.equipped ? "Desequipar" : "Equipar"}
                        </button>
                      )}
                      {title.canEdit && (
                        <button onClick={() => startEdit(title)} className="rounded-full p-1.5 text-mist/35 hover:bg-white/[0.05] hover:text-silver" aria-label="Editar título"><Pencil size={11} /></button>
                      )}
                      {(title.canEdit || title.canRevoke) && (
                        <button onClick={() => setConfirmRemove(title)} className="rounded-full p-1.5 text-mist/35 hover:bg-rose-500/10 hover:text-rose-300" aria-label="Remover título"><Trash2 size={11} /></button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
        title="Remover título"
        description="O título deixará de aparecer no perfil. Títulos concedidos por administradores não podem ser restaurados pelo usuário."
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmRemove(null)}>Cancelar</Button>
            <Button variant="danger" onClick={removeTitle} disabled={busy === confirmRemove?.userTitleId}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Remover
            </Button>
          </div>
        }
      >
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-5 text-center">
          {confirmRemove && <StyledTitle title={{ id: confirmRemove.titleId, text: confirmRemove.text, style: confirmRemove.style }} />}
        </div>
      </Modal>
    </>
  );
}
