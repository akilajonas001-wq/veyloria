"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Globe2, ImagePlus, Loader2, LockKeyhole, Sparkles, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { postJson, uploadImage } from "@/lib/client";
import { Button, buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CreateRoomForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    isPrivate: false,
    joinPolicy: "open" as "open" | "request",
  });
  const [cover, setCover] = useState("");
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onFile(file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    setUploading(true);
    try {
      const { url } = await uploadImage(file, "room-covers");
      setCover(url);
      toast.success("Capa enviada.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar a capa.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await postJson<{ id: string }>("/api/rooms", {
        name: form.name,
        description: form.description,
        coverUrl: cover || null,
        isPrivate: form.isPrivate,
        joinPolicy: form.isPrivate ? "invite_only" : form.joinPolicy,
      });
      toast.success("Sala criada. O portal está aberto.");
      router.push(`/rooms/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a sala.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-7 sm:px-6 lg:py-10">
      <Link href="/home" className="mb-6 inline-flex items-center gap-2 text-xs text-mist/50 transition hover:text-silver">
        <ArrowLeft size={14} /> Voltar ao meu universo
      </Link>

      <div className="mb-7">
        <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold/60"><Sparkles size={11} /> Novo mundo</div>
        <h1 className="font-display text-3xl font-semibold tracking-wide text-silver sm:text-4xl">Criar uma sala de RPG</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist/55">Dê um nome ao seu mundo. Você poderá alterar capa, descrição e permissões depois.</p>
      </div>

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_.82fr]">
        <div className="space-y-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 sm:p-6">
          <div>
            <label htmlFor="room-name" className="field-label">Nome da sala</label>
            <input
              id="room-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="field"
              placeholder="Ex.: A Corte das Sombras"
              minLength={3}
              maxLength={60}
              required
              autoFocus
            />
            <p className="mt-1.5 text-right text-[10px] text-mist/30">{form.name.length}/60</p>
          </div>

          <div>
            <label htmlFor="room-description" className="field-label">Descrição</label>
            <textarea
              id="room-description"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="field min-h-32 resize-y"
              placeholder="Que tipo de história acontece aqui? Que personagens procuram este mundo?"
              maxLength={1200}
            />
            <p className="mt-1.5 text-right text-[10px] text-mist/30">{form.description.length}/1200</p>
          </div>

          <div>
            <span className="field-label">Quem pode entrar?</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, isPrivate: false }))}
                className={cn(
                  "rounded-xl border p-4 text-left transition",
                  !form.isPrivate ? "border-violet-300/30 bg-violet-500/[0.08]" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15"
                )}
              >
                <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-silver"><Globe2 size={15} className="text-emerald-300/80" /> Sala pública</span>
                <span className="block text-[11px] leading-relaxed text-mist/45">Aparece na exploração. Pode ter entrada aberta ou aprovação do dono.</span>
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, isPrivate: true }))}
                className={cn(
                  "rounded-xl border p-4 text-left transition",
                  form.isPrivate ? "border-amber-300/25 bg-amber-400/[0.06]" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15"
                )}
              >
                <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-silver"><LockKeyhole size={15} className="text-amber-300/80" /> Sala privada</span>
                <span className="block text-[11px] leading-relaxed text-mist/45">Só entra quem receber o ID, o link de convite ou um convite direto.</span>
              </button>
            </div>
          </div>

          {!form.isPrivate && (
            <div>
              <label className="field-label">Política de entrada</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { value: "open", label: "Entrada imediata" },
                  { value: "request", label: "Requer aprovação" },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, joinPolicy: option.value as "open" | "request" }))}
                    className={cn(
                      "rounded-full border px-4 py-2 text-xs transition",
                      form.joinPolicy === option.value
                        ? "border-violet-300/30 bg-violet-500/10 text-violet-100"
                        : "border-white/[0.08] bg-white/[0.02] text-mist hover:border-white/15"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs text-rose-200">{error}</div>}

          <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] pt-4">
            <Link href="/home" className={buttonClass("ghost")}>Cancelar</Link>
            <Button type="submit" disabled={loading || uploading || form.name.trim().length < 3}>
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {loading ? "Tecendo o mundo..." : "Criar sala"}
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <span className="field-label">Imagem de capa</span>
            <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-gradient-to-br from-[#1a1436] to-[#091019]">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt="Prévia da capa" className="h-52 w-full object-cover" />
              ) : (
                <div className="grid h-52 place-items-center">
                  <div className="text-center">
                    <ImagePlus size={28} className="mx-auto text-violet-300/30" />
                    <p className="mt-2 text-[11px] text-mist/35">A capa define a primeira impressão.</p>
                  </div>
                </div>
              )}
              {uploading && <div className="absolute inset-0 grid place-items-center bg-[#070a14]/60 backdrop-blur-sm"><Loader2 size={22} className="animate-spin text-violet-200" /></div>}
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className={buttonClass("secondary", "flex-1 py-2 text-xs")}>
                <Upload size={13} /> {cover ? "Substituir" : "Enviar imagem"}
              </button>
              {cover && (
                <button type="button" onClick={() => setCover("")} className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 text-mist hover:text-rose-300" aria-label="Remover capa">
                  <X size={14} />
                </button>
              )}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-mist/30">JPG, PNG, WebP ou GIF · até 6 MB. A capa é opcional.</p>
          </div>

          <div className="rounded-2xl border border-violet-300/10 bg-violet-500/[0.035] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet-200/60">Depois de criar</p>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-mist/45">
              <li>• Copie o ID e o link de convite no menu da sala.</li>
              <li>• Convide jogadores e defina administradores.</li>
              <li>• Personalize o fundo do chat e as permissões.</li>
            </ul>
          </div>
        </div>
      </form>
    </div>
  );
}
