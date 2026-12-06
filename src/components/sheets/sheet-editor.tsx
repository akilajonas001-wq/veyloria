"use client";

import { useRef, useState } from "react";
import { AlignCenter, ImagePlus, Italic, Loader2, Palette, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { SheetDocument } from "@/components/sheets/sheet-document";
import { uploadImage } from "@/lib/client";
import { SHEET_COLOR_PALETTE, replaceSheetImageToken } from "@/lib/sheet-markup";
import { cn } from "@/lib/utils";

export function SheetEditor({
  content,
  onContentChange,
  imageUrl,
  onImageUrlChange,
  backgroundUrl,
  onBackgroundUrlChange,
}: {
  content: string;
  onContentChange: (value: string) => void;
  imageUrl: string | null;
  onImageUrlChange: (value: string | null) => void;
  backgroundUrl: string | null;
  onBackgroundUrlChange: (value: string | null) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const placeholderInputRef = useRef<HTMLInputElement>(null);
  const [colorOpen, setColorOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingPlaceholder, setPendingPlaceholder] = useState<number | null>(null);

  function insertToken(token: string, cursorOffset = token.length) {
    const element = textareaRef.current;
    if (!element) {
      onContentChange(`${content}${token}`);
      return;
    }
    const start = element.selectionStart ?? content.length;
    const end = element.selectionEnd ?? content.length;
    const next = `${content.slice(0, start)}${token}${content.slice(end)}`;
    onContentChange(next);
    requestAnimationFrame(() => {
      element.focus();
      const position = start + cursorOffset;
      element.setSelectionRange(position, position);
    });
  }

  async function addPlaceholderImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || pendingPlaceholder === null) return;
    setUploading(true);
    try {
      const { url } = await uploadImage(file, "sheets");
      onContentChange(replaceSheetImageToken(content, pendingPlaceholder, url));
      toast.success("Imagem adicionada à ficha.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
      setPendingPlaceholder(null);
    }
  }

  function startPlaceholderUpload(index: number) {
    setPendingPlaceholder(index);
    placeholderInputRef.current?.click();
  }

  return (
    <div className="space-y-3">
      <p className="field-label !mb-0">Anotações do personagem</p>
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#080b16]/70">
        <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.06] px-2 py-1.5">
          <ToolbarButton icon={AlignCenter} label="Centralizar" onClick={() => insertToken("[c]")} />
          <ToolbarButton icon={Italic} label="Itálico" onClick={() => insertToken("[i]")} />
          <button
            type="button"
            onClick={() => insertToken("[ci]")}
            title="Centralizar e itálico"
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[10px] font-semibold text-mist/80 transition hover:bg-white/[0.06] hover:text-silver"
          >
            <AlignCenter size={13} /> <span className="italic">CI</span>
          </button>
          <span className="mx-0.5 h-4 w-px bg-white/10" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setColorOpen((current) => !current)}
            title="Cor do texto"
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[10px] font-semibold text-mist/80 transition hover:bg-white/[0.06] hover:text-silver",
              colorOpen && "bg-white/[0.06] text-silver"
            )}
          >
            <Palette size={13} /> Cor
          </button>
          <ToolbarButton icon={ImagePlus} label="Imagem" onClick={() => insertToken("[img]")} />
          <span className="ml-auto hidden text-[9px] text-mist/45 sm:block">
            [c] [i] [ci] [c-img] [cor] [img]
          </span>
        </div>

        {colorOpen && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] px-2 py-2">
            {SHEET_COLOR_PALETTE.map((color) => (
              <button
                key={color.value}
                type="button"
                title={color.name}
                aria-label={`Cor ${color.name}`}
                onClick={() => {
                  insertToken(`[cor:${color.value}]`);
                  setColorOpen(false);
                }}
                className="h-5 w-5 rounded-full border border-white/25 transition hover:scale-110"
                style={{ backgroundColor: color.value }}
              />
            ))}
            <label className="relative ml-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-white/30 text-[8px] text-mist/60" title="Outra cor">
              +
              <input
                type="color"
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={(event) => {
                  insertToken(`[cor:${event.target.value}]`);
                  setColorOpen(false);
                }}
              />
            </label>
            <span className="text-[9px] text-mist/45">A cor vale até a próxima linha em branco.</span>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={content}
          onChange={(event) => onContentChange(event.target.value)}
          maxLength={20000}
          spellCheck
          placeholder={"[c]Nome do personagem\n[img]\n[ci]Raça · Classe · Idade\n\nEscreva a história, aparência e tudo o que quiser…"}
          className="min-h-[260px] w-full resize-y bg-transparent px-3.5 py-3 font-body text-[13px] leading-6 text-silver outline-none placeholder:text-mist/35 sm:min-h-[300px] sm:text-[14px]"
        />
      </div>

      <p className="text-[10px] leading-relaxed text-mist/50">
        Comece a linha com <span className="font-semibold text-mist/80">[c]</span> para centralizar o texto,{" "}
        <span className="font-semibold text-mist/80">[i]</span> para itálico,{" "}
        <span className="font-semibold text-mist/80">[ci]</span> para os dois,{" "}
        <span className="font-semibold text-mist/80">[cor:#a78bfa]</span> para colorir e{" "}
        <span className="font-semibold text-mist/80">[img]</span> para inserir uma imagem. A imagem fica à esquerda;
        para centralizar, use <span className="font-semibold text-mist/80">[c][img]</span> na mesma linha,{" "}
        <span className="font-semibold text-mist/80">[c-img]</span> no lugar de{" "}
        <span className="font-semibold text-mist/80">[img]</span> ou{" "}
        <span className="font-semibold text-mist/80">[c-img:URL]</span>. Cada linha em branco inicia um novo parágrafo.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <ImageField
          label="Foto da ficha"
          hint="É a imagem exibida lado a lado no seu perfil."
          value={imageUrl}
          onChange={onImageUrlChange}
          portrait
        />
        <ImageField
          label="Fundo do texto"
          hint="Imagem que fica atrás das anotações."
          value={backgroundUrl}
          onChange={onBackgroundUrlChange}
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="field-label !mb-0">Prévia</p>
          <span className="text-[9px] text-mist/40">É assim que a ficha será exibida.</span>
        </div>
        <SheetDocument
          content={content}
          backgroundUrl={backgroundUrl}
          onAddImage={startPlaceholderUpload}
          emptyLabel="As anotações aparecerão aqui."
          className="min-h-[160px]"
        />
      </div>

      <input
        ref={placeholderInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={addPlaceholderImage}
      />
      {uploading && (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-[#03040a]/55 backdrop-blur-sm">
          <span className="flex items-center gap-2 rounded-full border border-white/10 bg-[#0b0f1d] px-4 py-2 text-[11px] text-silver">
            <Loader2 size={13} className="animate-spin" /> Enviando imagem…
          </span>
        </div>
      )}
    </div>
  );
}

function ToolbarButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof AlignCenter;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[10px] font-semibold text-mist/80 transition hover:bg-white/[0.06] hover:text-silver"
    >
      <Icon size={13} /> {label}
    </button>
  );
}

function ImageField({
  label,
  hint,
  value,
  onChange,
  portrait = false,
}: {
  label: string;
  hint: string;
  value: string | null;
  onChange: (value: string | null) => void;
  portrait?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const { url } = await uploadImage(file, "sheets");
      onChange(url);
      toast.success("Imagem enviada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden rounded-lg border border-dashed border-white/12 bg-black/25 text-mist/45 transition hover:border-violet-300/35 hover:text-mist",
          portrait ? "h-20 w-16" : "h-16 w-24"
        )}
        aria-label={`${value ? "Trocar" : "Enviar"} ${label.toLowerCase()}`}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <Upload size={15} />
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-[#060812]/70">
            <Loader2 size={14} className="animate-spin text-violet-200" />
          </span>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-silver">{label}</p>
        <p className="mt-0.5 text-[9px] leading-relaxed text-mist/50">{hint}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[9px] font-semibold text-mist transition hover:border-violet-300/30 hover:text-silver"
          >
            {value ? "Trocar imagem" : "Enviar imagem"}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] text-rose-300/70 transition hover:bg-rose-500/10 hover:text-rose-300"
            >
              <X size={10} /> Remover
            </button>
          )}
        </div>
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={upload} />
    </div>
  );
}
