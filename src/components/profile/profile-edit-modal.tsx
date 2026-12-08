"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Move, Save, Upload, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/avatar";
import { patchJson, uploadImage } from "@/lib/client";
import { accentTextStyle, PROFILE_ACCENT_COLORS, resolveProfileAccent } from "@/lib/profile-color";
import { cn } from "@/lib/utils";

type Framing = { x: number; y: number; zoom: number };

export function ProfileEditModal({
  open,
  onClose,
  profile,
}: {
  open: boolean;
  onClose: () => void;
  profile: {
    username: string;
    rpg_name: string | null;
    status_text: string | null;
    bio: string;
    avatar_url: string | null;
    cover_url: string | null;
    avatar_framing: Framing;
    cover_position: number;
    accent_color: string | null;
    frame_css_class: string | null;
    frame_image_url: string | null;
    cover_frame_css_class?: string | null;
  };
}) {
  const router = useRouter();
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const [rpgName, setRpgName] = useState(profile.rpg_name ?? "");
  const [statusText, setStatusText] = useState(profile.status_text ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [cover, setCover] = useState(profile.cover_url);
  const [framing, setFraming] = useState<Framing>(profile.avatar_framing ?? { x: 50, y: 50, zoom: 1 });
  const [coverPosition, setCoverPosition] = useState(profile.cover_position ?? 50);
  const [accent, setAccent] = useState(profile.accent_color ?? "#d7dcf0");
  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);
  const [saving, setSaving] = useState(false);
  const resolvedAccent = resolveProfileAccent(accent);
  const previewName = rpgName.trim() || `#${profile.username}`;
  const previewStatus = statusText.trim();

  async function upload(kind: "avatar" | "cover", file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    setUploading(kind);
    try {
      const { url } = await uploadImage(file, kind === "avatar" ? "avatars" : "covers");
      if (kind === "avatar") setAvatar(url);
      else setCover(url);
      toast.success("Imagem atualizada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(null);
    }
  }

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    dragRef.current = { x: framing.x, y: framing.y, startX: event.clientX, startY: event.clientY };
  }

  function drag(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = ((event.clientX - dragRef.current.startX) / rect.width) * 100;
    const dy = ((event.clientY - dragRef.current.startY) / rect.height) * 100;
    setFraming((current) => ({
      ...current,
      x: Math.min(100, Math.max(0, dragRef.current ? dragRef.current.x - dx : current.x)),
      y: Math.min(100, Math.max(0, dragRef.current ? dragRef.current.y - dy : current.y)),
    }));
  }

  async function save() {
    setSaving(true);
    try {
      await patchJson("/api/profile", {
        rpgName: rpgName.trim() || null,
        statusText: statusText.trim() || null,
        bio,
        avatarUrl: avatar,
        coverUrl: cover,
        avatarFraming: framing,
        coverPosition,
        accentColor: accent,
      });
      toast.success("Perfil atualizado.");
      onClose();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o perfil.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editar perfil"
      description="Sua identidade em Veyloria. As mudanças aparecem em todo o universo."
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={save} disabled={saving || !!uploading}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {saving ? "Salvando..." : "Salvar alterações"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="relative">
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#1a1436] to-[#091019]">
            <div
              className="relative h-40 w-full bg-cover sm:h-44"
              style={cover ? { backgroundImage: `url(${cover})`, backgroundPosition: `center ${coverPosition}%` } : undefined}
            >
              {!cover && (
                <div className="grid h-full place-items-center text-[11px] text-mist/30">
                  <span className="flex items-center gap-2"><ImagePlus size={15} /> Nenhuma capa enviada</span>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070a14]/80 via-transparent to-transparent" />
              {profile.cover_frame_css_class && (
                <span className={cn("cover-frame", profile.cover_frame_css_class)} aria-hidden />
              )}
            </div>
            <div className="absolute right-3 top-3 flex gap-2">
              <input ref={coverInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => upload("cover", e.target.files?.[0])} />
              {cover && (
                <button type="button" onClick={() => setCover(null)} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-[#070a14]/80 text-mist backdrop-blur hover:text-rose-300" aria-label="Remover capa">
                  <X size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={() => coverInput.current?.click()}
                disabled={uploading === "cover"}
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#070a14]/80 px-3 py-1.5 text-[10px] text-silver backdrop-blur transition hover:bg-[#070a14]"
              >
                {uploading === "cover" ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} Capa
              </button>
            </div>
          </div>
          <div className="relative z-10 -mt-12 flex items-center gap-3 pl-14 pr-4 pb-1 sm:pl-16">
            <div
              className="relative touch-none select-none"
              onPointerDown={startDrag}
              onPointerMove={drag}
              onPointerUp={() => { dragRef.current = null; }}
              onPointerCancel={() => { dragRef.current = null; }}
              title="Arraste para ajustar o enquadramento"
            >
              <Avatar
                username={profile.username}
                src={avatar}
                frameClass={profile.frame_css_class}
                frameImage={profile.frame_image_url}
                position={framing}
                size="xl"
                className="cursor-grab active:cursor-grabbing drop-shadow-[0_18px_30px_rgba(0,0,0,.7)]"
              />
              <span className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-[#070a14]/90 text-mist/60">
                <Move size={12} />
              </span>
            </div>
            <div className="mb-1 flex flex-wrap gap-2">
              <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => upload("avatar", e.target.files?.[0])} />
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                disabled={uploading === "avatar"}
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] text-silver transition hover:bg-white/[0.08]"
              >
                {uploading === "avatar" ? <Loader2 size={12} className="animate-spin" /> : <UserRound size={12} />} Avatar
              </button>
              {avatar && (
                <button type="button" onClick={() => setAvatar(null)} className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] text-mist/50 transition hover:text-rose-300">
                  Remover
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex justify-between"><span className="field-label">Posição horizontal</span><span className="text-[10px] text-mist/35">{Math.round(framing.x)}%</span></div>
            <input type="range" min={0} max={100} value={framing.x} onChange={(e) => setFraming((f) => ({ ...f, x: Number(e.target.value) }))} className="w-full accent-violet-500" />
          </div>
          <div>
            <div className="mb-1 flex justify-between"><span className="field-label">Posição vertical</span><span className="text-[10px] text-mist/35">{Math.round(framing.y)}%</span></div>
            <input type="range" min={0} max={100} value={framing.y} onChange={(e) => setFraming((f) => ({ ...f, y: Number(e.target.value) }))} className="w-full accent-violet-500" />
          </div>
          <div>
            <div className="mb-1 flex justify-between"><span className="field-label">Zoom do avatar</span><span className="text-[10px] text-mist/35">{framing.zoom.toFixed(2)}x</span></div>
            <input type="range" min={1} max={3} step={0.05} value={framing.zoom} onChange={(e) => setFraming((f) => ({ ...f, zoom: Number(e.target.value) }))} className="w-full accent-violet-500" />
          </div>
          <div>
            <div className="mb-1 flex justify-between"><span className="field-label">Posição da capa</span><span className="text-[10px] text-mist/35">{coverPosition}%</span></div>
            <input type="range" min={0} max={100} value={coverPosition} onChange={(e) => setCoverPosition(Number(e.target.value))} className="w-full accent-violet-500" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="profile-rpg-name">Nome do personagem</label>
            <input id="profile-rpg-name" value={rpgName} onChange={(e) => setRpgName(e.target.value)} maxLength={40} className="field" placeholder="Ex.: Lyra Voss" />
          </div>
          <div>
            <label className="field-label" htmlFor="profile-status">Frase de status</label>
            <input id="profile-status" value={statusText} onChange={(e) => setStatusText(e.target.value)} maxLength={140} className="field" placeholder="Ex.: Procurando uma nova crônica" />
          </div>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="field-label !mb-0">Cor de destaque</span>
            <span className="font-mono text-[10px] text-mist/35">{accent}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PROFILE_ACCENT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setAccent(color)}
                className={cn(
                  "h-6 w-6 rounded-full border-2 transition hover:scale-110",
                  accent.toLowerCase() === color
                    ? "border-white shadow-[0_0_12px_rgba(255,255,255,.35)]"
                    : "border-transparent"
                )}
                style={{ background: color }}
                aria-label={`Cor ${color}`}
              />
            ))}
            <label
              className={cn(
                "relative ml-1 grid h-6 w-6 cursor-pointer place-items-center rounded-full border border-white/20 bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]",
                !(PROFILE_ACCENT_COLORS as readonly string[]).includes(accent.toLowerCase()) &&
                  "ring-2 ring-white/70 ring-offset-2 ring-offset-[#0b0f1e]"
              )}
              title="Cor personalizada"
            >
              <input
                type="color"
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-mist/50">
            Aplicada ao nome, ao @id e à frase de status.{" "}
            {resolvedAccent.adjusted
              ? "Sua cor foi clareada automaticamente para continuar legível sobre a capa."
              : "Se a cor ficar difícil de ler sobre a capa, o contraste é ajustado automaticamente."}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#080d18]">
          <div
            className="h-36 w-full bg-cover"
            style={
              cover
                ? { backgroundImage: `url(${cover})`, backgroundPosition: `center ${coverPosition}%` }
                : { background: "radial-gradient(circle at 28% 18%, #2a2154, #0a0e1b 72%)" }
            }
          />
          {profile.cover_frame_css_class && (
            <span className={cn("cover-frame", profile.cover_frame_css_class)} aria-hidden />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080d18] via-[#080d18]/30 to-transparent" />
          <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(125%_130%_at_28%_100%,rgba(6,9,18,.86)_0%,rgba(6,9,18,.5)_40%,transparent_70%)]" />
          <div className="absolute inset-x-3 bottom-2 px-1 pb-1">
            <p className="profile-identity-shadow font-display text-lg font-semibold leading-tight" style={accentTextStyle(accent)}>
              {previewName}
            </p>
            <p className="profile-identity-shadow font-mono text-[10px]" style={{ color: resolvedAccent.color }}>
              #{profile.username}
            </p>
            {previewStatus && (
              <p className="profile-identity-shadow mt-0.5 truncate font-accent text-[12px] italic" style={{ color: resolvedAccent.color }}>
                “{previewStatus}”
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="profile-bio">Biografia</label>
          <textarea
            id="profile-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={3000}
            className={cn("field min-h-40 resize-y leading-relaxed")}
            placeholder="Quem é seu personagem? De onde vem, o que busca e que marcas carrega?"
          />
          <p className="mt-1 text-right text-[10px] text-mist/25">{bio.length}/3000</p>
        </div>
      </div>
    </Modal>
  );
}
