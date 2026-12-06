"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenText, Copy, Loader2, Pencil, Plus, Save, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SheetDocument } from "@/components/sheets/sheet-document";
import { SheetEditor } from "@/components/sheets/sheet-editor";
import { SheetPortrait } from "@/components/sheets/sheet-portrait";
import { postJson } from "@/lib/client";
import { legacySheetContent, sheetFirstLine } from "@/lib/sheet-markup";
import { cn, formatDateTime } from "@/lib/utils";

export type SheetItem = {
  id: string;
  name: string;
  room_id: string | null;
  room_name: string | null;
  is_default: boolean;
  data: Record<string, string>;
  content: string;
  image_url: string | null;
  background_url: string | null;
  updated_at: string;
};

function sheetCharacterName(sheet: SheetItem) {
  return sheetFirstLine(sheet.content) || sheet.data?.character_name?.trim() || sheet.name;
}

const PLACEHOLDER_GRADIENTS = [
  "from-violet-500/25 via-indigo-500/10 to-ice/10",
  "from-ice/20 via-sky-500/10 to-violet-500/15",
  "from-gold/20 via-amber-500/10 to-rose-500/10",
  "from-emerald-400/20 via-teal-500/10 to-ice/10",
  "from-rose-400/20 via-fuchsia-500/10 to-violet-500/15",
];

export function SheetManager({
  sheets: initialSheets,
  rooms,
  editable,
}: {
  sheets: SheetItem[];
  rooms: { id: string; name: string }[];
  editable: boolean;
}) {
  const router = useRouter();
  const [sheets, setSheets] = useState(initialSheets);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SheetItem | null>(null);
  const [viewing, setViewing] = useState<SheetItem | null>(null);
  const [name, setName] = useState("Ficha geral");
  const [roomId, setRoomId] = useState<string>("");
  const [content, setContent] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [backgroundUrl, setBackgroundUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SheetItem | null>(null);

  useEffect(() => {
    setSheets(initialSheets);
  }, [initialSheets]);

  function openCreate() {
    setEditing(null);
    setName("Ficha geral");
    setRoomId("");
    setContent("");
    setImageUrl(null);
    setBackgroundUrl(null);
    setOpen(true);
  }

  function openEdit(sheet: SheetItem) {
    setViewing(null);
    setEditing(sheet);
    setName(sheet.name);
    setRoomId(sheet.room_id ?? "");
    setContent(sheet.content?.trim() ? sheet.content : legacySheetContent(sheet.data));
    setImageUrl(sheet.image_url);
    setBackgroundUrl(sheet.background_url);
    setOpen(true);
  }

  async function save() {
    if (!name.trim()) return;
    setBusy("save");
    try {
      if (editing) {
        await postJson("/api/sheets", {
          action: "update",
          sheetId: editing.id,
          name,
          roomId: roomId || null,
          content,
          imageUrl,
          backgroundUrl,
        });
        toast.success("Ficha atualizada.");
      } else {
        await postJson("/api/sheets", {
          action: "create",
          name,
          roomId: roomId || null,
          content,
          imageUrl,
          backgroundUrl,
          isDefault: false,
        });
        toast.success("Ficha criada.");
      }
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a ficha.");
    } finally {
      setBusy(null);
    }
  }

  async function action(sheet: SheetItem, kind: "duplicate" | "default" | "delete") {
    setBusy(`${kind}:${sheet.id}`);
    try {
      if (kind === "delete") {
        await postJson("/api/sheets", { action: "delete", sheetId: sheet.id });
        setSheets((current) => current.filter((item) => item.id !== sheet.id));
        setDeleteTarget(null);
        setViewing(null);
        toast.success("Ficha excluída.");
      } else {
        await postJson("/api/sheets", { action: kind, sheetId: sheet.id });
        if (kind === "duplicate") {
          toast.success("Ficha duplicada.");
          setViewing(null);
        } else {
          setSheets((current) => current.map((item) => ({ ...item, is_default: item.id === sheet.id })));
          setViewing((current) => (current ? { ...current, is_default: current.id === sheet.id } : current));
          toast.success("Ficha definida como padrão.");
        }
      }
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="sheets" className="soft-panel p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="section-title flex items-center gap-2"><BookOpenText size={16} className="text-ice/70" /> Fichas de personagem</h2>
        {editable && sheets.length > 0 && (
          <button onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/20 bg-violet-500/[0.07] px-3 py-1.5 text-[10px] font-semibold text-violet-200 transition hover:bg-violet-500/15">
            <Plus size={11} /> Nova ficha
          </button>
        )}
      </div>

      {sheets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-8 text-center">
          <BookOpenText size={20} className="mx-auto text-mist/25" />
          <p className="mt-2 text-sm text-mist/55">{editable ? "Nenhuma ficha ainda. Crie a primeira e dê forma ao seu personagem." : "Este perfil ainda não compartilhou fichas."}</p>
          {editable && <Button onClick={openCreate} variant="secondary" className="mt-4 !text-xs"><Plus size={13} /> Criar ficha</Button>}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {sheets.map((sheet, index) => {
            const character = sheetCharacterName(sheet);
            return (
              <div key={sheet.id} className="group relative">
                <button
                  type="button"
                  onClick={() => setViewing(sheet)}
                  className="relative block aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#0a0e1b] text-left transition hover:border-violet-300/25 hover:shadow-[0_18px_45px_-25px_rgba(124,58,237,.7)]"
                  title={character}
                >
                  {sheet.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sheet.image_url}
                      alt={character}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <span className={cn("flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br p-3", PLACEHOLDER_GRADIENTS[index % PLACEHOLDER_GRADIENTS.length])}>
                      <BookOpenText size={22} className="text-white/35" />
                      <span className="line-clamp-3 text-center font-display text-[12px] leading-tight text-silver/80">{character}</span>
                    </span>
                  )}
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#05070f]/95 via-[#05070f]/55 to-transparent px-2 pb-2 pt-6 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <span className="block truncate text-[11px] font-semibold text-white">{character}</span>
                    <span className="block truncate text-[9px] text-mist/60">{sheet.room_name ?? "Todas as salas"}</span>
                  </span>
                  {sheet.is_default && (
                    <span className="absolute left-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full border border-gold/35 bg-[#0a0e1b]/80 text-gold" title="Ficha padrão">
                      <Star size={10} className="fill-gold/70" />
                    </span>
                  )}
                </button>
                {editable && (
                  <button
                    type="button"
                    onClick={() => openEdit(sheet)}
                    className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-[#0a0e1b]/80 text-mist opacity-100 backdrop-blur transition hover:text-silver sm:opacity-0 sm:group-hover:opacity-100"
                    title="Editar ficha"
                    aria-label={`Editar ${character}`}
                  >
                    <Pencil size={12} />
                  </button>
                )}
              </div>
            );
          })}
          {editable && (
            <button
              type="button"
              onClick={openCreate}
              className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/12 bg-white/[0.015] text-mist/45 transition hover:border-violet-300/35 hover:bg-violet-500/[0.05] hover:text-violet-200"
            >
              <Plus size={20} />
              <span className="text-[10px] font-semibold">Nova ficha</span>
            </button>
          )}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar ficha" : "Nova ficha"}
        description="Escreva livremente. Use os comandos para dar forma ao texto."
        size="xl"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={busy === "save" || !name.trim()}>
              {busy === "save" ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Salvar ficha
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="sheet-name">Nome da ficha</label>
              <input id="sheet-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} className="field" />
            </div>
            <div>
              <label className="field-label" htmlFor="sheet-room">Sala vinculada</label>
              <select id="sheet-room" value={roomId} onChange={(event) => setRoomId(event.target.value)} className="field text-xs">
                <option value="">Ficha geral (todas as salas)</option>
                {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </div>
          </div>
          <SheetEditor
            content={content}
            onContentChange={setContent}
            imageUrl={imageUrl}
            onImageUrlChange={setImageUrl}
            backgroundUrl={backgroundUrl}
            onBackgroundUrlChange={setBackgroundUrl}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        leading={
          viewing ? <SheetPortrait src={viewing.image_url} name={sheetCharacterName(viewing)} /> : null
        }
        title={viewing ? sheetCharacterName(viewing) : "Ficha"}
        description={viewing ? `${viewing.name}${viewing.room_name ? ` · ${viewing.room_name}` : " · Todas as salas"}` : ""}
        size="xl"
        footer={
          viewing ? (
            <div className="flex flex-wrap items-center gap-2">
              {editable && (
                <>
                  <Button variant="secondary" onClick={() => openEdit(viewing)} className="!text-xs">
                    <Pencil size={12} /> Editar
                  </Button>
                  <button onClick={() => action(viewing, "duplicate")} disabled={busy === `duplicate:${viewing.id}`} className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1.5 text-[10px] text-mist transition hover:text-silver">
                    {busy === `duplicate:${viewing.id}` ? <Loader2 size={10} className="animate-spin" /> : <Copy size={10} />} Duplicar
                  </button>
                  {!viewing.is_default && (
                    <button onClick={() => action(viewing, "default")} disabled={busy === `default:${viewing.id}`} className="inline-flex items-center gap-1 rounded-full bg-gold/[0.06] px-2.5 py-1.5 text-[10px] text-gold/80 transition hover:bg-gold/10">
                      {busy === `default:${viewing.id}` ? <Loader2 size={10} className="animate-spin" /> : <Star size={10} />} Tornar padrão
                    </button>
                  )}
                  <button onClick={() => setDeleteTarget(viewing)} className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] text-rose-300/70 transition hover:bg-rose-500/10 hover:text-rose-300">
                    <Trash2 size={10} /> Excluir
                  </button>
                </>
              )}
              {!editable && (
                <span className="text-[10px] text-mist/45">Atualizada em {formatDateTime(viewing.updated_at)}</span>
              )}
            </div>
          ) : null
        }
      >
        {viewing && (
          <SheetDocument
            content={viewing.content}
            data={viewing.data}
            backgroundUrl={viewing.background_url}
            emptyLabel="Esta ficha ainda não tem anotações."
          />
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && action(deleteTarget, "delete")}
        title="Excluir ficha"
        description="A ficha será removida permanentemente do seu perfil."
        confirmLabel="Excluir"
        danger
        loading={busy === `delete:${deleteTarget?.id}`}
      />
    </section>
  );
}
