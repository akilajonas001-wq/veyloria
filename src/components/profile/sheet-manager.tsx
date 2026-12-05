"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenText, Copy, Loader2, Pencil, Plus, Save, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { postJson } from "@/lib/client";
import { cn, formatDateTime } from "@/lib/utils";

export type SheetItem = {
  id: string;
  name: string;
  room_id: string | null;
  room_name: string | null;
  is_default: boolean;
  data: Record<string, string>;
  image_url: string | null;
  updated_at: string;
};

const FIELDS: { key: string; label: string; multiline?: boolean; placeholder: string }[] = [
  { key: "character_name", label: "Nome do personagem", placeholder: "Quem habita esta ficha?" },
  { key: "race", label: "Raça / Origem", placeholder: "Humano, elfo, algo antigo..." },
  { key: "class", label: "Classe / Ofício", placeholder: "Maga, ladino, guardião..." },
  { key: "age", label: "Idade", placeholder: "Ex.: 127 anos" },
  { key: "appearance", label: "Aparência", placeholder: "Olhos, marcas, vestes...", multiline: true },
  { key: "personality", label: "Personalidade", placeholder: "Como age e o que teme...", multiline: true },
  { key: "history", label: "História", placeholder: "De onde vem, o que viveu...", multiline: true },
  { key: "abilities", label: "Habilidades", placeholder: "Dons, magias, talentos...", multiline: true },
  { key: "equipment", label: "Equipamentos", placeholder: "Armas, relíquias, itens...", multiline: true },
  { key: "notes", label: "Anotações", placeholder: "Segredos, ganchos, objetivos...", multiline: true },
];

const EMPTY_DATA = Object.fromEntries(FIELDS.map((field) => [field.key, ""])) as Record<string, string>;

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
  const [name, setName] = useState("Ficha geral");
  const [roomId, setRoomId] = useState<string>("");
  const [data, setData] = useState<Record<string, string>>(EMPTY_DATA);
  const [isDefault, setIsDefault] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SheetItem | null>(null);
  const [expanded, setExpanded] = useState<string | null>(sheets[0]?.id ?? null);

  function openCreate() {
    setEditing(null);
    setName("Ficha geral");
    setRoomId("");
    setData({ ...EMPTY_DATA });
    setIsDefault(false);
    setOpen(true);
  }

  function openEdit(sheet: SheetItem) {
    setEditing(sheet);
    setName(sheet.name);
    setRoomId(sheet.room_id ?? "");
    setData({ ...EMPTY_DATA, ...sheet.data });
    setIsDefault(sheet.is_default);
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
          data,
          isDefault,
        });
        toast.success("Ficha atualizada.");
      } else {
        await postJson("/api/sheets", {
          action: "create",
          name,
          roomId: roomId || null,
          data,
          isDefault,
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
        toast.success("Ficha excluída.");
      } else {
        await postJson("/api/sheets", { action: kind, sheetId: sheet.id });
        toast.success(kind === "duplicate" ? "Ficha duplicada." : "Ficha definida como padrão.");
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
        {editable && (
          <button onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/20 bg-violet-500/[0.07] px-3 py-1.5 text-[10px] font-semibold text-violet-200 transition hover:bg-violet-500/15">
            <Plus size={11} /> Nova ficha
          </button>
        )}
      </div>

      {sheets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-8 text-center">
          <BookOpenText size={20} className="mx-auto text-mist/20" />
          <p className="mt-2 text-sm text-mist/40">{editable ? "Nenhuma ficha ainda. Crie a primeira e dê forma ao seu personagem." : "Este perfil ainda não compartilhou fichas."}</p>
          {editable && <Button onClick={openCreate} variant="secondary" className="mt-4 !text-xs"><Plus size={13} /> Criar ficha</Button>}
        </div>
      ) : (
        <div className="space-y-2">
          {sheets.map((sheet) => {
            const isOpen = expanded === sheet.id;
            const filled = FIELDS.filter((field) => sheet.data?.[field.key]?.trim());
            return (
              <article key={sheet.id} className="overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.015]">
                <button onClick={() => setExpanded(isOpen ? null : sheet.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.02]">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ice/10 text-ice/70"><BookOpenText size={14} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-silver">{sheet.name}</span>
                      {sheet.is_default && <span className="chip !gap-1 !px-2 !py-0.5 !text-[8px] text-gold/70"><Star size={8} /> Padrão</span>}
                      {sheet.room_name && <span className="chip !px-2 !py-0.5 !text-[8px]">{sheet.room_name}</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] text-mist/35">
                      {filled.length ? filled.slice(0, 3).map((field) => `${field.label}: ${sheet.data[field.key]}`).join(" · ") : "Ficha vazia"}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-[9px] text-mist/25 sm:block">{formatDateTime(sheet.updated_at)}</span>
                </button>

                {isOpen && (
                  <div className="border-t border-white/[0.05] px-4 py-4">
                    {filled.length === 0 ? (
                      <p className="text-[11px] text-mist/35">Nenhum campo preenchido.</p>
                    ) : (
                      <dl className="grid gap-3 sm:grid-cols-2">
                        {filled.map((field) => (
                          <div key={field.key} className={field.multiline ? "sm:col-span-2" : ""}>
                            <dt className="text-[9px] font-semibold uppercase tracking-[0.16em] text-mist/35">{field.label}</dt>
                            <dd className="message-body mt-0.5 text-[12px] leading-5 text-mist/75">{sheet.data[field.key]}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {editable && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.05] pt-3">
                        <button onClick={() => openEdit(sheet)} className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] text-mist transition hover:text-silver"><Pencil size={10} /> Editar</button>
                        <button onClick={() => action(sheet, "duplicate")} disabled={busy === `duplicate:${sheet.id}`} className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] text-mist transition hover:text-silver">
                          {busy === `duplicate:${sheet.id}` ? <Loader2 size={10} className="animate-spin" /> : <Copy size={10} />} Duplicar
                        </button>
                        {!sheet.is_default && (
                          <button onClick={() => action(sheet, "default")} disabled={busy === `default:${sheet.id}`} className="inline-flex items-center gap-1 rounded-full bg-gold/[0.06] px-2.5 py-1 text-[10px] text-gold/70 transition hover:bg-gold/10">
                            {busy === `default:${sheet.id}` ? <Loader2 size={10} className="animate-spin" /> : <Star size={10} />} Tornar padrão
                          </button>
                        )}
                        <button onClick={() => setDeleteTarget(sheet)} className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-rose-300/60 transition hover:bg-rose-500/10 hover:text-rose-300"><Trash2 size={10} /> Excluir</button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar ficha" : "Nova ficha"}
        description="Fichas ficam ligadas ao seu perfil ou a uma sala específica."
        size="lg"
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
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="sheet-name">Nome da ficha</label>
              <input id="sheet-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field" />
            </div>
            <div>
              <label className="field-label" htmlFor="sheet-room">Sala vinculada</label>
              <select id="sheet-room" value={roomId} onChange={(e) => setRoomId(e.target.value)} className="field text-xs">
                <option value="">Ficha geral (todas as salas)</option>
                {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </div>
          </div>
          <label className={cn("flex items-center gap-2 text-[11px] text-mist/55", editing?.is_default && "opacity-50")}>
            <input type="checkbox" checked={isDefault || Boolean(editing?.is_default)} disabled={Boolean(editing?.is_default)} onChange={(e) => setIsDefault(e.target.checked)} className="accent-violet-500" />
            Exibir como ficha padrão do perfil
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.key} className={field.multiline ? "sm:col-span-2" : ""}>
                <label className="field-label" htmlFor={`sheet-${field.key}`}>{field.label}</label>
                {field.multiline ? (
                  <textarea
                    id={`sheet-${field.key}`}
                    value={data[field.key] ?? ""}
                    onChange={(e) => setData((current) => ({ ...current, [field.key]: e.target.value }))}
                    maxLength={3000}
                    className="field min-h-20 resize-y"
                    placeholder={field.placeholder}
                  />
                ) : (
                  <input
                    id={`sheet-${field.key}`}
                    value={data[field.key] ?? ""}
                    onChange={(e) => setData((current) => ({ ...current, [field.key]: e.target.value }))}
                    maxLength={3000}
                    className="field"
                    placeholder={field.placeholder}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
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
