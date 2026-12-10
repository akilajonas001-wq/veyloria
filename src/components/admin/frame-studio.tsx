"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Crosshair,
  ExternalLink,
  Frame as FrameIcon,
  ImagePlus,
  Info,
  Loader2,
  Move,
  Plus,
  RotateCcw,
  Save,
  Scaling,
  Search,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { uploadImage, apiFetch } from "@/lib/client";
import {
  FRAME_STRETCH_MAX,
  FRAME_STRETCH_MIN,
  frameMeshGeometry,
  measureOpaqueArt,
  warpFramePixels,
} from "@/lib/frame-mesh";
import {
  DEFAULT_FRAME_EFFECT,
  DEFAULT_FRAME_EFFECT2,
  FRAME_ACCESS_LABEL,
  FRAME_EFFECT_LABEL,
  FRAME_EFFECT_STYLES,
  type FrameAccess,
  type FrameEffectStyle,
} from "@/lib/frames";
import { FRAME_CATEGORIES } from "@/lib/titles";
import { cn } from "@/lib/utils";

export type StudioFrame = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string | null;
  access: FrameAccess;
  unlockDays: number | null;
  imageUrl: string;
  sourceUrl: string | null;
  scale: number;
  offsetX: number;
  offsetY: number;
  stretchX: number;
  stretchY: number;
  display: number;
  effectStyle: FrameEffectStyle;
  effectColor: string;
  effectIntensity: number;
  effect2Style: FrameEffectStyle;
  effect2Color: string;
  effect2Intensity: number;
};

type Draft = {
  id: string | null;
  slug: string;
  name: string;
  category: string;
  description: string;
  access: FrameAccess;
  unlockDays: number | null;
  sourceUrl: string | null;
  previewUrl: string | null;
  scale: number;
  offsetX: number;
  offsetY: number;
  stretchX: number;
  stretchY: number;
  effectStyle: FrameEffectStyle;
  effectColor: string;
  effectIntensity: number;
  effect2Style: FrameEffectStyle;
  effect2Color: string;
  effect2Intensity: number;
};

const ACCESS_OPTIONS: FrameAccess[] = ["free", "time", "staff", "founder", "grant"];

// Cada célula reserva o espaço total da moldura (200% do avatar) para as
// prévias de tamanho real não se sobreporem.
const PREVIEW_CELLS = { sm: 80, md: 104, lg: 156, xl: 232 } as const;

const DEFAULTS = {
  scale: 2,
  offsetX: 0,
  offsetY: 0,
  stretchX: 1,
  stretchY: 1,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

type ArtMeasure = {
  ratio: number;
  maxX: number;
  maxY: number;
  maxRadius: number;
};

function fallbackMeasure(): ArtMeasure {
  return { ratio: 1, maxX: 0.5, maxY: 0.5, maxRadius: Math.SQRT1_2 };
}

/** Lê a arte num canvas pequeno para descobrir o quanto ela ocupa de verdade. */
function measureImage(image: HTMLImageElement): ArtMeasure {
  const width = 256;
  const ratio = image.naturalHeight && image.naturalWidth ? image.naturalHeight / image.naturalWidth : 1;
  const height = Math.max(1, Math.round(width * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { ...fallbackMeasure(), ratio };
  context.clearRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height).data;
  return { ratio, ...measureOpaqueArt(data, width, height) };
}


function frameEffectOf(
  style: FrameEffectStyle,
  color: string,
  intensity: number,
  fallback = "#a78bfa"
) {
  if (style === "none") return null;
  return {
    style,
    color: HEX_COLOR.test(color) ? color : fallback,
    intensity: clamp(intensity, 0, 2),
  };
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

function toDraft(frame: StudioFrame): Draft {
  return {
    id: frame.id,
    slug: frame.slug,
    name: frame.name,
    category: frame.category,
    description: frame.description ?? "",
    access: frame.access,
    unlockDays: frame.unlockDays,
    sourceUrl: frame.sourceUrl ?? frame.imageUrl,
    previewUrl: frame.imageUrl,
    scale: frame.scale,
    offsetX: frame.offsetX,
    offsetY: frame.offsetY,
    stretchX: frame.stretchX,
    stretchY: frame.stretchY,
    effectStyle: frame.effectStyle,
    effectColor: frame.effectColor,
    effectIntensity: frame.effectIntensity,
    effect2Style: frame.effect2Style,
    effect2Color: frame.effect2Color,
    effect2Intensity: frame.effect2Intensity,
  };
}

function fingerprint(draft: Draft) {
  return JSON.stringify({
    slug: draft.slug,
    name: draft.name,
    category: draft.category,
    description: draft.description,
    access: draft.access,
    unlockDays: draft.access === "time" ? draft.unlockDays : null,
    sourceUrl: draft.sourceUrl,
    scale: Number(draft.scale.toFixed(4)),
    offsetX: Number(draft.offsetX.toFixed(3)),
    offsetY: Number(draft.offsetY.toFixed(3)),
    stretchX: Number(draft.stretchX.toFixed(3)),
    stretchY: Number(draft.stretchY.toFixed(3)),
    effectStyle: draft.effectStyle,
    effectColor: draft.effectColor.toLowerCase(),
    effectIntensity: Number(draft.effectIntensity.toFixed(2)),
    effect2Style: draft.effect2Style,
    effect2Color: draft.effect2Color.toLowerCase(),
    effect2Intensity: Number(draft.effect2Intensity.toFixed(2)),
  });
}

const EMPTY_DRAFT: Draft = {
  id: null,
  slug: "",
  name: "",
  category: "Exclusivas",
  description: "",
  access: "founder",
  unlockDays: 30,
  sourceUrl: null,
  previewUrl: null,
  ...DEFAULTS,
  effectStyle: DEFAULT_FRAME_EFFECT.style,
  effectColor: DEFAULT_FRAME_EFFECT.color,
  effectIntensity: DEFAULT_FRAME_EFFECT.intensity,
  effect2Style: DEFAULT_FRAME_EFFECT2.style,
  effect2Color: DEFAULT_FRAME_EFFECT2.color,
  effect2Intensity: DEFAULT_FRAME_EFFECT2.intensity,
};

function EffectControls({
  label,
  style,
  color,
  intensity,
  fallback,
  onChange,
}: {
  label: string;
  style: FrameEffectStyle;
  color: string;
  intensity: number;
  fallback: string;
  onChange: (patch: { style?: FrameEffectStyle; color?: string; intensity?: number }) => void;
}) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-black/15 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-mist/45">{label}</span>
        <span className={cn("text-[10px]", style === "none" ? "text-mist/30" : "text-gold/80")}>
          {FRAME_EFFECT_LABEL[style]}
        </span>
      </div>
      <div className="mt-2">
        <select
          value={style}
          onChange={(event) => onChange({ style: event.target.value as FrameEffectStyle })}
          className="field w-full !py-2 !text-[12px]"
          aria-label={`Estilo do ${label.toLowerCase()}`}
        >
          {FRAME_EFFECT_STYLES.map((option) => (
            <option key={option} value={option}>{FRAME_EFFECT_LABEL[option]}</option>
          ))}
        </select>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <input
          type="color"
          value={HEX_COLOR.test(color) ? color : fallback}
          onChange={(event) => onChange({ color: event.target.value })}
          className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-white/15 bg-transparent p-0"
          aria-label={`Cor do ${label.toLowerCase()}`}
        />
        <input
          value={color}
          onChange={(event) => {
            const value = event.target.value.trim();
            if (/^#[0-9a-fA-F]{0,6}$/.test(value)) onChange({ color: value });
          }}
          maxLength={7}
          spellCheck={false}
          className="field min-w-0 flex-1 !px-2 !py-2 !text-[11px] uppercase tracking-tight"
          aria-label={`Cor hexadecimal do ${label.toLowerCase()}`}
        />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={2}
          step={0.1}
          value={intensity}
          onChange={(event) => onChange({ intensity: Number(event.target.value) })}
          className="min-w-0 flex-1 accent-gold"
          aria-label={`Intensidade do ${label.toLowerCase()}`}
        />
        <span className="w-8 text-right text-[10px] text-mist/35">{intensity.toFixed(1)}x</span>
      </div>
    </div>
  );
}

export function FrameStudio({
  initialFrames,
  founder,
}: {
  initialFrames: StudioFrame[];
  founder: { username: string; avatarUrl: string | null; framing: { x: number; y: number; zoom: number } | null };
}) {
  const router = useRouter();
  const [frames, setFrames] = useState(initialFrames);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft>(initialFrames[0] ? toDraft(initialFrames[0]) : EMPTY_DRAFT);
  const [savedPrint, setSavedPrint] = useState(initialFrames[0] ? fingerprint(toDraft(initialFrames[0])) : fingerprint(EMPTY_DRAFT));
  const [guide, setGuide] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fitting, setFitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<"move" | "mesh">("move");
  const [artInfo, setArtInfo] = useState<ArtMeasure | null>(null);
  const [meshPreview, setMeshPreview] = useState<{ key: string; url: string } | null>(null);
  const [previewFit, setPreviewFit] = useState(1);
  const [slugTouched, setSlugTouched] = useState(Boolean(initialFrames[0]));
  const fileInput = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; offsetX: number; offsetY: number; size: number } | null>(null);
  const meshDragRef = useRef<{
    axis: "x" | "y" | "xy";
    signX: number;
    signY: number;
    startX: number;
    startY: number;
    stretchX: number;
    stretchY: number;
    size: number;
    travelX: number;
    travelY: number;
  } | null>(null);
  const imageCache = useRef<Map<string, { image: HTMLImageElement; measure: ArtMeasure }>>(new Map());
  const meshPreviewUrl = useRef<string | null>(null);

  const previewFrame = draft.sourceUrl ?? draft.previewUrl;
  const previewEffect = frameEffectOf(draft.effectStyle, draft.effectColor, draft.effectIntensity);
  const previewEffect2 = frameEffectOf(
    draft.effect2Style,
    draft.effect2Color,
    draft.effect2Intensity,
    "#7dd3fc"
  );
  const meshActive = draft.stretchX !== 1 || draft.stretchY !== 1;
  const measure = artInfo ?? fallbackMeasure();
  const meshGeometry = frameMeshGeometry({
    scale: draft.scale,
    offsetX: draft.offsetX,
    offsetY: draft.offsetY,
    ratio: measure.ratio,
    maxX: measure.maxX,
    maxY: measure.maxY,
    maxRadius: measure.maxRadius,
    stretchX: draft.stretchX,
    stretchY: draft.stretchY,
  });
  const previewDisplay = meshActive ? meshGeometry.display : 2;
  const warpedPreview = meshActive ? meshPreview?.url ?? null : null;
  const previewImage = warpedPreview ?? previewFrame;
  // A prévia usa sempre a escala necessária para o maior esticamento possível.
  // Assim o tamanho do palco não muda no meio do arraste e o ponto acompanha o
  // mouse em vez de "fugir" quando a arte cresce.
  const meshFitDisplay = frameMeshGeometry({
    scale: draft.scale,
    offsetX: draft.offsetX,
    offsetY: draft.offsetY,
    ratio: measure.ratio,
    maxX: measure.maxX,
    maxY: measure.maxY,
    maxRadius: measure.maxRadius,
    stretchX: FRAME_STRETCH_MAX,
    stretchY: FRAME_STRETCH_MAX,
  }).display;
  const meshTravelX = Math.max(0.05, measure.maxX * draft.scale + Math.abs(draft.offsetX) / 100 - 0.5);
  const meshTravelY = Math.max(0.05, measure.maxY * draft.scale + Math.abs(draft.offsetY) / 100 - 0.5);
  const dirty = fingerprint(draft) !== savedPrint;

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return frames;
    return frames.filter((frame) => frame.name.toLowerCase().includes(term) || frame.slug.includes(term));
  }, [frames, query]);

  function update(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function canLeave() {
    return !dirty || window.confirm("Você tem ajustes não salvos. Descartar as alterações?");
  }

  function selectFrame(frame: StudioFrame) {
    if (frame.id === draft.id) return;
    if (!canLeave()) return;
    const next = toDraft(frame);
    setDraft(next);
    setSavedPrint(fingerprint(next));
    setSlugTouched(true);
    setMeshPreview(null);
  }

  function startNew() {
    if (!canLeave()) return;
    setDraft(EMPTY_DRAFT);
    setSavedPrint(fingerprint(EMPTY_DRAFT));
    setSlugTouched(false);
    setMeshPreview(null);
  }

  function revert() {
    if (draft.id) {
      const frame = frames.find((item) => item.id === draft.id);
      if (frame) {
        const next = toDraft(frame);
        setDraft(next);
        setSavedPrint(fingerprint(next));
        setMeshPreview(null);
        toast.success("Ajustes revertidos.");
        return;
      }
    }
    setDraft(EMPTY_DRAFT);
    setSavedPrint(fingerprint(EMPTY_DRAFT));
    setMeshPreview(null);
  }

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.05 : 0.95;
      setDraft((current) => ({
        ...current,
        scale: Number(clamp(current.scale * factor, 0.25, 6).toFixed(3)),
      }));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  function measureStage() {
    const node = stageRef.current?.querySelector(".avatar-frame") as HTMLElement | null;
    return node?.getBoundingClientRect().width || 1;
  }

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!previewFrame) return;
    const size = measureStage();
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      offsetX: draft.offsetX,
      offsetY: draft.offsetY,
      size,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = ((event.clientX - drag.startX) / drag.size) * 100;
    const dy = ((event.clientY - drag.startY) / drag.size) * 100;
    update({
      offsetX: Number(clamp(drag.offsetX + dx, -200, 200).toFixed(2)),
      offsetY: Number(clamp(drag.offsetY + dy, -200, 200).toFixed(2)),
    });
  }

  function endDrag() {
    dragRef.current = null;
    setDragging(false);
  }

  function startMeshDrag(
    axis: "x" | "y" | "xy",
    signX: number,
    signY: number,
    event: React.PointerEvent<HTMLButtonElement>
  ) {
    if (!previewFrame) return;
    event.preventDefault();
    event.stopPropagation();
    meshDragRef.current = {
      axis,
      signX,
      signY,
      startX: event.clientX,
      startY: event.clientY,
      stretchX: draft.stretchX,
      stretchY: draft.stretchY,
      size: measureStage(),
      travelX: meshTravelX,
      travelY: meshTravelY,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onMeshDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = meshDragRef.current;
    if (!drag) return;
    // 1:1 com o mouse: o quanto o canto se move na tela é exatamente o quanto
    // o esticamento desloca a borda da moldura. Alt deixa o ajuste fino.
    const fine = event.altKey ? 0.25 : 1;
    const dx = (event.clientX - drag.startX) * fine;
    const dy = (event.clientY - drag.startY) * fine;
    const amountX = drag.signX * (dx / Math.max(12, drag.travelX * drag.size));
    const amountY = drag.signY * (dy / Math.max(12, drag.travelY * drag.size));

    let nextX = drag.stretchX;
    let nextY = drag.stretchY;
    const wantsX = drag.axis === "x" || drag.axis === "xy";
    const wantsY = drag.axis === "y" || drag.axis === "xy";

    if (event.shiftKey && wantsX && wantsY) {
      const amount = Math.abs(amountX) >= Math.abs(amountY) ? amountX : amountY;
      nextX = drag.stretchX + amount;
      nextY = drag.stretchY + amount;
    } else {
      if (wantsX) nextX = drag.stretchX + amountX;
      if (wantsY) nextY = drag.stretchY + amountY;
    }

    update({
      stretchX: Number(clamp(nextX, FRAME_STRETCH_MIN, FRAME_STRETCH_MAX).toFixed(3)),
      stretchY: Number(clamp(nextY, FRAME_STRETCH_MIN, FRAME_STRETCH_MAX).toFixed(3)),
    });
  }

  function endMeshDrag() {
    meshDragRef.current = null;
    setDragging(false);
  }

  function resetMesh() {
    update({ stretchX: 1, stretchY: 1 });
  }


  useEffect(() => {
    if (!previewFrame) {
      setArtInfo(null);
      return;
    }
    const cached = imageCache.current.get(previewFrame);
    setArtInfo(cached?.measure ?? null);
    if (cached) return;

    let cancelled = false;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (cancelled) return;
      try {
        const next = measureImage(image);
        imageCache.current.set(previewFrame, { image, measure: next });
        setArtInfo(next);
      } catch {
        setArtInfo(fallbackMeasure());
      }
    };
    image.onerror = () => {
      if (!cancelled) setArtInfo(fallbackMeasure());
    };
    image.src = previewFrame;
    return () => {
      cancelled = true;
    };
  }, [previewFrame]);

  useEffect(() => {
    if (!previewFrame || !meshActive) {
      const previous = meshPreviewUrl.current;
      meshPreviewUrl.current = null;
      if (previous) URL.revokeObjectURL(previous);
      setMeshPreview(null);
      return;
    }
    const cached = imageCache.current.get(previewFrame);
    if (!cached) return;

    let cancelled = false;
    const display = meshGeometry.display;
    const size = 700;
    let timer = 0;

    const build = () => {
      if (cancelled) return;
      const ppu = size / display;
      const artWidth = draft.scale * ppu;
      const artHeight = artWidth * cached.measure.ratio;
      const left = size / 2 + (draft.offsetX / 100) * ppu - artWidth / 2;
      const top = size / 2 + (draft.offsetY / 100) * ppu - artHeight / 2;

      const composed = document.createElement("canvas");
      composed.width = size;
      composed.height = size;
      const composedContext = composed.getContext("2d", { willReadFrequently: true });
      if (!composedContext) return;
      composedContext.clearRect(0, 0, size, size);
      composedContext.drawImage(cached.image, left, top, artWidth, artHeight);

      let source: Uint8ClampedArray;
      try {
        source = composedContext.getImageData(0, 0, size, size).data;
      } catch {
        return;
      }

      const warped = warpFramePixels(source, size, {
        center: size / 2,
        radius: ppu / 2,
        stretchX: draft.stretchX,
        stretchY: draft.stretchY,
      });

      const output = document.createElement("canvas");
      output.width = size;
      output.height = size;
      const outputContext = output.getContext("2d");
      if (!outputContext) return;
      const imageData = outputContext.createImageData(size, size);
      imageData.data.set(warped);
      outputContext.putImageData(imageData, 0, 0);

      output.toBlob((blob) => {
        if (cancelled || !blob) return;
        const url = URL.createObjectURL(blob);
        const previous = meshPreviewUrl.current;
        meshPreviewUrl.current = url;
        setMeshPreview({ key: `${previewFrame}|${draft.stretchX}|${draft.stretchY}`, url });
        if (previous) URL.revokeObjectURL(previous);
      }, "image/png");
    };

    // O arraste dispara muitos estados por segundo; um respiro curto evita
    // recalcular o warp inteiro em cada pixel do mouse.
    timer = window.setTimeout(build, 70);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    previewFrame,
    meshActive,
    draft.scale,
    draft.offsetX,
    draft.offsetY,
    draft.stretchX,
    draft.stretchY,
    meshGeometry.display,
    artInfo,
  ]);

  useEffect(
    () => () => {
      const previous = meshPreviewUrl.current;
      if (previous) URL.revokeObjectURL(previous);
    },
    []
  );

  // A malha pode deixar a arte maior que o palco. Em vez de cortar a prévia,
  // encolhemos o conjunto inteiro até caber — o que o fundador vê continua
  // sendo exatamente o resultado final, só em escala menor.
  useEffect(() => {
    if (!previewFrame || (!meshActive && mode !== "mesh")) {
      setPreviewFit(1);
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;

    let frame = 0;
    const compute = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const avatar = stage.querySelector(".avatar-frame") as HTMLElement | null;
        if (!avatar) return;
        const unit = Math.max(avatar.offsetWidth, avatar.offsetHeight, 1);
        const art = unit * meshFitDisplay;
        if (!Number.isFinite(art) || art <= 0) return;
        const available = Math.min(stage.clientWidth - 28, stage.clientHeight - 28);
        const next = Math.min(1, Math.max(0.45, available / art));
        setPreviewFit(Number(next.toFixed(4)));
      });
    };

    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(stage);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [previewFrame, meshActive, mode, meshFitDisplay]);

  async function uploadArt(file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    if (!/^image\/(png|webp|jpeg|gif)$/.test(file.type)) {
      toast.error("Envie um PNG, WEBP, JPG ou GIF.");
      return;
    }
    setUploading(true);
    try {
      const { url } = await uploadImage(file, "frames");
      update({ sourceUrl: url, previewUrl: url, stretchX: 1, stretchY: 1 });
      toast.success("Arte enviada. Encaixando o furo automaticamente…");
      await autoFit(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a arte.");
    } finally {
      setUploading(false);
    }
  }

  async function autoFit(sourceUrl = draft.sourceUrl) {
    if (!sourceUrl) {
      toast.error("Envie uma arte primeiro.");
      return;
    }
    setFitting(true);
    try {
      const data = await apiFetch<{ fit: { scale: number; offsetX: number; offsetY: number } }>(
        "/api/founder/frames",
        {
          method: "POST",
          body: JSON.stringify({ action: "fit", sourceUrl }),
        }
      );
      update({
        scale: Number(data.fit.scale.toFixed(3)),
        offsetX: Number(data.fit.offsetX.toFixed(2)),
        offsetY: Number(data.fit.offsetY.toFixed(2)),
      });
      toast.success("Furo identificado e arte encaixada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível encaixar automaticamente.");
    } finally {
      setFitting(false);
    }
  }

  async function save() {
    if (!draft.sourceUrl) {
      toast.error("Envie a arte da moldura antes de salvar.");
      return;
    }
    if (draft.name.trim().length < 2) {
      toast.error("Dê um nome para a moldura.");
      return;
    }
    if (!draft.slug || !/^[a-z0-9-]{3,50}$/.test(draft.slug)) {
      toast.error("O identificador precisa ter 3 a 50 caracteres (letras minúsculas, números e hífen).");
      return;
    }
    if (!HEX_COLOR.test(draft.effectColor) || !HEX_COLOR.test(draft.effect2Color)) {
      toast.error("Escolha uma cor válida para os efeitos (formato #rrggbb).");
      return;
    }
    setSaving(true);
    try {
      const data = await apiFetch<{ id: string; imageUrl: string; display?: number }>(
        "/api/founder/frames",
        {
          method: "POST",
          body: JSON.stringify({
            action: "save",
            id: draft.id ?? undefined,
            slug: draft.slug,
            name: draft.name.trim(),
            category: draft.category,
            description: draft.description,
            access: draft.access,
            unlockDays: draft.access === "time" ? draft.unlockDays ?? 30 : null,
            sourceUrl: draft.sourceUrl,
            scale: draft.scale,
            offsetX: draft.offsetX,
            offsetY: draft.offsetY,
            stretchX: draft.stretchX,
            stretchY: draft.stretchY,
            effectStyle: draft.effectStyle,
            effectColor: draft.effectColor,
            effectIntensity: draft.effectIntensity,
            effect2Style: draft.effect2Style,
            effect2Color: draft.effect2Color,
            effect2Intensity: draft.effect2Intensity,
          }),
        }
      );

      const nextDraft: Draft = { ...draft, id: data.id, previewUrl: data.imageUrl };
      setDraft(nextDraft);
      setSavedPrint(fingerprint(nextDraft));
      setSlugTouched(true);

      const record: StudioFrame = {
        id: data.id,
        slug: nextDraft.slug,
        name: nextDraft.name.trim(),
        category: nextDraft.category,
        description: nextDraft.description,
        access: nextDraft.access,
        unlockDays: nextDraft.access === "time" ? nextDraft.unlockDays ?? 30 : null,
        imageUrl: data.imageUrl,
        sourceUrl: nextDraft.sourceUrl,
        scale: nextDraft.scale,
        offsetX: nextDraft.offsetX,
        offsetY: nextDraft.offsetY,
        stretchX: nextDraft.stretchX,
        stretchY: nextDraft.stretchY,
        display: data.display ?? 2,
        effectStyle: nextDraft.effectStyle,
        effectColor: nextDraft.effectColor,
        effectIntensity: nextDraft.effectIntensity,
        effect2Style: nextDraft.effect2Style,
        effect2Color: nextDraft.effect2Color,
        effect2Intensity: nextDraft.effect2Intensity,
      };
      setFrames((current) => {
        const exists = current.some((item) => item.id === record.id);
        return exists ? current.map((item) => (item.id === record.id ? record : item)) : [record, ...current];
      });
      toast.success("Moldura salva e publicada no site.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a moldura.");
    } finally {
      setSaving(false);
    }
  }

  const scalePercent = Math.round(draft.scale * 100);
  const handleRight = 50 + meshGeometry.halfX * 100;
  const handleBottom = 50 + meshGeometry.halfY * 100;
  const meshHandles: Array<{
    key: string;
    axis: "x" | "y" | "xy";
    signX: number;
    signY: number;
    left: number;
    top: number;
    cursor: string;
    label: string;
    edge: boolean;
  }> = [
    { key: "top-left", axis: "xy", signX: -1, signY: -1, left: 100 - handleRight, top: 100 - handleBottom, cursor: "nwse-resize", label: "Esticar canto superior esquerdo", edge: false },
    { key: "top", axis: "y", signX: 0, signY: -1, left: 50, top: 100 - handleBottom, cursor: "ns-resize", label: "Ajustar altura superior", edge: true },
    { key: "top-right", axis: "xy", signX: 1, signY: -1, left: handleRight, top: 100 - handleBottom, cursor: "nesw-resize", label: "Esticar canto superior direito", edge: false },
    { key: "right", axis: "x", signX: 1, signY: 0, left: handleRight, top: 50, cursor: "ew-resize", label: "Ajustar largura direita", edge: true },
    { key: "bottom-right", axis: "xy", signX: 1, signY: 1, left: handleRight, top: handleBottom, cursor: "nwse-resize", label: "Esticar canto inferior direito", edge: false },
    { key: "bottom", axis: "y", signX: 0, signY: 1, left: 50, top: handleBottom, cursor: "ns-resize", label: "Ajustar altura inferior", edge: true },
    { key: "bottom-left", axis: "xy", signX: -1, signY: 1, left: 100 - handleRight, top: handleBottom, cursor: "nesw-resize", label: "Esticar canto inferior esquerdo", edge: false },
    { key: "left", axis: "x", signX: -1, signY: 0, left: 100 - handleRight, top: 50, cursor: "ew-resize", label: "Ajustar largura esquerda", edge: true },
  ];

  return (
    <div className="space-y-4">
      <section className="soft-panel relative overflow-hidden px-5 py-5 md:px-6">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(520px 200px at 8% -10%, rgba(216,181,106,.16), transparent 70%), radial-gradient(420px 200px at 92% 0%, rgba(124,58,237,.18), transparent 70%)",
          }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-gold/70">
              <Sparkles size={12} /> Somente o fundador
            </p>
            <h1 className="mt-2 font-display text-2xl font-semibold text-silver sm:text-3xl">Estúdio de molduras</h1>
            <p className="mt-1.5 max-w-2xl text-sm text-mist/60">
              Envie a arte, ajuste o tamanho e a posição do furo com precisão e publique na hora. Tudo o que você vê
              aqui é exatamente o que aparece nos perfis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/profile/${founder.username}`} target="_blank" className="btn-secondary !px-3.5 !py-2 !text-xs">
              <ExternalLink size={13} /> Ver meu perfil
            </Link>
            <Button variant="gold" onClick={startNew} className="!px-4 !py-2 !text-xs">
              <Plus size={14} /> Nova moldura
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_340px]">
        <aside className="soft-panel flex max-h-[720px] flex-col overflow-hidden">
          <div className="border-b border-white/[0.06] p-3">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist/40" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar moldura…"
                className="field !py-2.5 !pl-9 !text-sm"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {filtered.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-mist/45">Nenhuma moldura encontrada.</p>
            )}
            {filtered.map((frame) => {
              const active = frame.id === draft.id;
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => selectFrame(frame)}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition",
                    active
                      ? "border-gold/35 bg-gold/[0.07]"
                      : "border-transparent hover:border-white/10 hover:bg-white/[0.035]"
                  )}
                >
                  <Avatar
                    username={frame.name}
                    src={founder.avatarUrl}
                    frameClass="frame-exclusive"
                    frameImage={frame.imageUrl}
                    frameDisplay={frame.display}
                    frameEffect={frameEffectOf(frame.effectStyle, frame.effectColor, frame.effectIntensity)}
                    frameEffect2={frameEffectOf(
                      frame.effect2Style,
                      frame.effect2Color,
                      frame.effect2Intensity,
                      "#7dd3fc"
                    )}
                    position={founder.framing}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-xs font-semibold", active ? "text-gold" : "text-silver")}>
                      {frame.name}
                    </span>
                    <span className="block truncate text-[10px] text-mist/40">
                      {frame.category} · {FRAME_ACCESS_LABEL[frame.access]}
                    </span>
                  </span>
                  {active && <Check size={13} className="shrink-0 text-gold" />}
                </button>
              );
            })}
          </div>
          <div className="border-t border-white/[0.06] px-3 py-2.5 text-[10px] leading-relaxed text-mist/35">
            {frames.length} moldura{frames.length === 1 ? "" : "s"} de arte no site.
          </div>
        </aside>

        <section className="soft-panel flex flex-col overflow-hidden">
          <div
            ref={stageRef}
            className="relative grid min-h-[380px] flex-1 place-items-center overflow-hidden px-4 py-6 md:min-h-[640px]"
            style={{
              background:
                "radial-gradient(420px 320px at 50% 42%, rgba(124,58,237,.16), transparent 72%), radial-gradient(360px 260px at 72% 82%, rgba(216,181,106,.10), transparent 70%), #080b16",
            }}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.14]"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)",
                backgroundSize: "44px 44px",
                maskImage: "radial-gradient(circle at 50% 50%, black 30%, transparent 78%)",
              }}
            />

            {!previewFrame ? (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="relative flex flex-col items-center gap-3 rounded-3xl border border-dashed border-white/15 bg-white/[0.02] px-10 py-12 text-center transition hover:border-gold/40 hover:bg-gold/[0.03]"
              >
                <span className="grid h-14 w-14 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-gold/80">
                  <ImagePlus size={22} />
                </span>
                <span className="text-sm font-semibold text-silver">Envie a arte da moldura</span>
                <span className="max-w-[240px] text-[11px] leading-relaxed text-mist/45">
                  PNG com o furo transparente no centro. O encaixe automático encontra o furo e centraliza a foto.
                </span>
              </button>
            ) : (
              <div className="relative">
                <div
                  className={cn(
                    "relative touch-none select-none transition-transform duration-150",
                    mode === "mesh"
                      ? "cursor-default"
                      : dragging
                        ? "cursor-grabbing"
                        : "cursor-grab"
                  )}
                  style={{
                    transform: previewFit < 1 ? `scale(${previewFit})` : undefined,
                    transformOrigin: "center",
                  }}
                  onPointerDown={mode === "move" ? startDrag : undefined}
                  onPointerMove={mode === "move" ? onDrag : undefined}
                  onPointerUp={mode === "move" ? endDrag : undefined}
                  onPointerCancel={mode === "move" ? endDrag : undefined}
                  role="application"
                  aria-label={mode === "move" ? "Arraste para mover a moldura" : "Puxe os pontos para ajustar a malha"}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    const step = event.shiftKey ? 2 : 0.5;
                    if (mode === "mesh") {
                      const meshStep = event.shiftKey ? 0.05 : 0.02;
                      const fix = (value: number) =>
                        Number(clamp(value, FRAME_STRETCH_MIN, FRAME_STRETCH_MAX).toFixed(3));
                      if (event.key === "ArrowLeft") update({ stretchX: fix(draft.stretchX - meshStep) });
                      else if (event.key === "ArrowRight") update({ stretchX: fix(draft.stretchX + meshStep) });
                      else if (event.key === "ArrowUp") update({ stretchY: fix(draft.stretchY + meshStep) });
                      else if (event.key === "ArrowDown") update({ stretchY: fix(draft.stretchY - meshStep) });
                      else return;
                      event.preventDefault();
                      return;
                    }
                    if (event.key === "ArrowLeft") update({ offsetX: clamp(draft.offsetX - step, -200, 200) });
                    else if (event.key === "ArrowRight") update({ offsetX: clamp(draft.offsetX + step, -200, 200) });
                    else if (event.key === "ArrowUp") update({ offsetY: clamp(draft.offsetY - step, -200, 200) });
                    else if (event.key === "ArrowDown") update({ offsetY: clamp(draft.offsetY + step, -200, 200) });
                    else return;
                    event.preventDefault();
                  }}
                >
                  <Avatar
                    username={founder.username}
                    src={founder.avatarUrl}
                    frameClass="frame-exclusive"
                    frameImage={previewImage}
                    frameDisplay={previewDisplay}
                    frameTransform={
                      warpedPreview
                        ? null
                        : { scale: draft.scale, offsetX: draft.offsetX, offsetY: draft.offsetY }
                    }
                    frameEffect={previewEffect}
                    frameEffect2={previewEffect2}
                    position={founder.framing}
                    size="editor"
                    className="drop-shadow-[0_30px_60px_rgba(0,0,0,.85)]"
                  />
                  {guide && (
                    <span aria-hidden className="pointer-events-none absolute inset-0">
                      <span className="absolute left-1/2 top-1/2 h-[128%] w-px -translate-x-1/2 -translate-y-1/2 bg-[linear-gradient(transparent,rgba(0,255,255,.45),transparent)]" />
                      <span className="absolute left-1/2 top-1/2 h-px w-[128%] -translate-x-1/2 -translate-y-1/2 bg-[linear-gradient(90deg,transparent,rgba(0,255,255,.45),transparent)]" />
                      <span className="absolute left-1/2 top-1/2 h-[100%] w-[100%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/40" />
                      <span className="absolute left-1/2 top-1/2 h-[200%] w-[200%] -translate-x-1/2 -translate-y-1/2 border border-white/[0.08]" />
                    </span>
                  )}
                  {mode === "mesh" && (
                    <span aria-hidden className="pointer-events-none absolute inset-0 z-20">
                      <span
                        className="absolute border border-dashed border-gold/45"
                        style={{
                          left: `${100 - handleRight}%`,
                          top: `${100 - handleBottom}%`,
                          width: `${(handleRight - 50) * 2}%`,
                          height: `${(handleBottom - 50) * 2}%`,
                        }}
                      />
                    </span>
                  )}
                  {mode === "mesh" &&
                    meshHandles.map((handle) => (
                      <button
                        key={handle.key}
                        type="button"
                        aria-label={handle.label}
                        onPointerDown={(event) =>
                          startMeshDrag(handle.axis, handle.signX, handle.signY, event)
                        }
                        onPointerMove={onMeshDrag}
                        onPointerUp={endMeshDrag}
                        onPointerCancel={endMeshDrag}
                        className="absolute z-30 h-7 w-7 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/70"
                        style={{ left: `${handle.left}%`, top: `${handle.top}%`, cursor: handle.cursor }}
                      >
                        <span
                          className={cn(
                            "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-[#0b0e1a] shadow-[0_0_12px_rgba(216,181,106,.75)] transition hover:scale-110",
                            handle.edge ? "h-3.5 w-3.5 border-gold/90" : "h-3 w-3 border-gold"
                          )}
                        >
                          <span className="absolute inset-1 rounded-full bg-gold/70" />
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-white/[0.06] px-5 py-4">
            <div className="flex flex-col items-center gap-2">
              <div className="inline-flex rounded-lg border border-white/10 bg-black/20 p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("move")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-semibold transition",
                    mode === "move" ? "bg-gold/15 text-gold" : "text-mist/50 hover:text-silver"
                  )}
                >
                  <Move size={12} /> Mover
                </button>
                <button
                  type="button"
                  onClick={() => setMode("mesh")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-semibold transition",
                    mode === "mesh" ? "bg-gold/15 text-gold" : "text-mist/50 hover:text-silver"
                  )}
                >
                  <Scaling size={12} /> Malha
                </button>
              </div>
              <p className="text-center text-[10px] leading-relaxed text-mist/40">
                {mode === "move" ? (
                  <>
                    <Move size={10} className="mr-1 inline" /> Arraste para mover · roda do mouse para o tamanho
                  </>
                ) : (
                  <>
                    <Scaling size={10} className="mr-1 inline" /> Arraste os cantos e bordas · Shift mantém a proporção · Alt ajusta fino
                  </>
                )}
              </p>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="field-label !mb-0">Tamanho da arte</span>
                <span className="text-[11px] font-semibold text-gold">{scalePercent}%</span>
              </div>
              <input
                type="range"
                min={25}
                max={450}
                step={1}
                value={scalePercent}
                onChange={(event) => update({ scale: Number(event.target.value) / 100 })}
                className="w-full accent-gold"
                aria-label="Tamanho da arte"
              />
              <div className="mt-1 flex justify-between text-[9px] uppercase tracking-wider text-mist/30">
                <span>25%</span>
                <span>200% padrão</span>
                <span>450%</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="field-label !mb-0 flex items-center justify-between">
                  Horizontal <span className="font-normal normal-case tracking-normal text-mist/35">{draft.offsetX.toFixed(1)}%</span>
                </span>
                <input
                  type="number"
                  step={0.1}
                  value={Number(draft.offsetX.toFixed(2))}
                  onChange={(event) => update({ offsetX: clamp(Number(event.target.value) || 0, -200, 200) })}
                  className="field !py-2 !text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="field-label !mb-0 flex items-center justify-between">
                  Vertical <span className="font-normal normal-case tracking-normal text-mist/35">{draft.offsetY.toFixed(1)}%</span>
                </span>
                <input
                  type="number"
                  step={0.1}
                  value={Number(draft.offsetY.toFixed(2))}
                  onChange={(event) => update({ offsetY: clamp(Number(event.target.value) || 0, -200, 200) })}
                  className="field !py-2 !text-sm"
                />
              </label>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="field-label !mb-0 flex items-center gap-1.5">
                  <Scaling size={12} className="text-gold/80" /> Malha da moldura
                </span>
                <button
                  type="button"
                  onClick={resetMesh}
                  disabled={!meshActive}
                  className="text-[10px] font-semibold text-mist/40 transition hover:text-gold disabled:opacity-30"
                >
                  Redefinir
                </button>
              </div>
              <div className="mt-2.5 space-y-2.5">
                <label className="block">
                  <span className="flex items-center justify-between text-[10px] text-mist/50">
                    Largura <span className="font-semibold text-gold">{Math.round(draft.stretchX * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={FRAME_STRETCH_MIN * 100}
                    max={FRAME_STRETCH_MAX * 100}
                    step={1}
                    value={Math.round(draft.stretchX * 100)}
                    onChange={(event) =>
                      update({
                        stretchX: clamp(Number(event.target.value) / 100, FRAME_STRETCH_MIN, FRAME_STRETCH_MAX),
                      })
                    }
                    className="w-full accent-gold"
                    aria-label="Largura da moldura"
                  />
                </label>
                <label className="block">
                  <span className="flex items-center justify-between text-[10px] text-mist/50">
                    Altura <span className="font-semibold text-gold">{Math.round(draft.stretchY * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={FRAME_STRETCH_MIN * 100}
                    max={FRAME_STRETCH_MAX * 100}
                    step={1}
                    value={Math.round(draft.stretchY * 100)}
                    onChange={(event) =>
                      update({
                        stretchY: clamp(Number(event.target.value) / 100, FRAME_STRETCH_MIN, FRAME_STRETCH_MAX),
                      })
                    }
                    className="w-full accent-gold"
                    aria-label="Altura da moldura"
                  />
                </label>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-mist/35">
                O furo do avatar nunca deforma. 100% mantém a arte original; os cantos e as bordas do palco fazem o
                mesmo ajuste com o mouse.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => autoFit()}
                disabled={fitting || uploading || !draft.sourceUrl}
                title="Encontra o furo transparente e alinha a foto do avatar"
                className="!px-3 !py-2 !text-[11px]"
              >
                {fitting ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />} Encaixe automático
              </Button>
              <Button
                variant="ghost"
                onClick={() => update({ offsetX: 0, offsetY: 0 })}
                title="Centraliza a arte no avatar"
                className="!px-3 !py-2 !text-[11px]"
              >
                <Crosshair size={13} /> Centralizar arte
              </Button>
              <Button
                variant="ghost"
                onClick={() => update({ scale: DEFAULTS.scale })}
                title="Volta a arte ao tamanho padrão de 200%"
                className="!px-3 !py-2 !text-[11px]"
              >
                <FrameIcon size={13} /> 200%
              </Button>
              <Button
                variant="ghost"
                onClick={() => setGuide((value) => !value)}
                title="Mostra o círculo da foto e a borda do canvas"
                className={cn("!px-3 !py-2 !text-[11px]", guide && "!text-cyan-200/80")}
              >
                <Info size={13} /> Guia
              </Button>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-mist/35">No site</span>
                <span className="text-[9px] text-mist/25">tamanhos reais</span>
              </div>
              <div className="mt-1 flex items-end gap-2 overflow-x-auto pb-1">
                {(["sm", "md", "lg", "xl"] as const).map((size) => (
                  <div
                    key={size}
                    className="flex shrink-0 flex-col items-center gap-1"
                    style={{ width: PREVIEW_CELLS[size] }}
                  >
                    <Avatar
                      username={founder.username}
                      src={founder.avatarUrl}
                      frameClass="frame-exclusive"
                      frameImage={previewImage}
                      frameDisplay={previewDisplay}
                      frameTransform={
                        warpedPreview
                          ? null
                          : { scale: draft.scale, offsetX: draft.offsetX, offsetY: draft.offsetY }
                      }
                      frameEffect={previewEffect}
                      frameEffect2={previewEffect2}
                      position={founder.framing}
                      size={size}
                    />
                    <span className="text-[8px] uppercase tracking-wider text-mist/25">{size}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <aside className="soft-panel flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/60">
              {draft.id ? "Editar moldura" : "Nova moldura"}
            </p>
            {dirty && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-gold">não salvo</span>}
          </div>

          <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
            <div>
              <span className="field-label">Arte da moldura</span>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/webp,image/jpeg,image/gif"
                className="hidden"
                onChange={(event) => uploadArt(event.target.files?.[0])}
              />
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-[#070a14]">
                  {previewFrame ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewFrame} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <ImagePlus size={18} className="text-mist/40" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    disabled={uploading}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-silver transition hover:text-gold"
                  >
                    {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                    {previewFrame ? "Trocar arte" : "Enviar arte"}
                  </button>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-mist/35">PNG com furo transparente · até 6 MB</p>
                </div>
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="frame-name">Nome</label>
              <input
                id="frame-name"
                value={draft.name}
                maxLength={60}
                onChange={(event) => {
                  const name = event.target.value;
                  const patch: Partial<Draft> = { name };
                  if (!slugTouched) patch.slug = slugify(name);
                  update(patch);
                }}
                className="field !py-2.5 !text-sm"
                placeholder="Ex.: Gótica Real com Rosas e Coroa"
              />
            </div>

            <div>
              <label className="field-label" htmlFor="frame-slug">Identificador</label>
              <input
                id="frame-slug"
                value={draft.slug}
                disabled={Boolean(draft.id)}
                onChange={(event) => {
                  setSlugTouched(true);
                  update({ slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") });
                }}
                className="field !py-2.5 !text-sm disabled:opacity-50"
                placeholder="gótica-real"
              />
              {!draft.id && <p className="mt-1 text-[10px] text-mist/30">Endereço interno da moldura. Não muda depois de criada.</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="field-label" htmlFor="frame-category">Categoria</label>
                <select
                  id="frame-category"
                  value={draft.category}
                  onChange={(event) => update({ category: event.target.value })}
                  className="field !py-2.5 !text-sm"
                >
                  {FRAME_CATEGORIES.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="frame-access">Classificação</label>
                <select
                  id="frame-access"
                  value={draft.access}
                  onChange={(event) => update({ access: event.target.value as FrameAccess })}
                  className="field !py-2.5 !text-sm"
                >
                  {ACCESS_OPTIONS.map((access) => (
                    <option key={access} value={access}>{FRAME_ACCESS_LABEL[access]}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="field-label !mb-0">Efeitos da moldura</span>
                <span className="max-w-[55%] truncate text-right text-[10px] text-mist/35">
                  {[draft.effectStyle, draft.effect2Style]
                    .filter((style) => style !== "none")
                    .map((style) => FRAME_EFFECT_LABEL[style])
                    .join(" + ") || "Sem efeito"}
                </span>
              </div>
              <div className="mt-2 space-y-2">
                <EffectControls
                  label="Efeito 1"
                  style={draft.effectStyle}
                  color={draft.effectColor}
                  intensity={draft.effectIntensity}
                  fallback="#a78bfa"
                  onChange={(patch) =>
                    update({
                      ...(patch.style !== undefined ? { effectStyle: patch.style } : {}),
                      ...(patch.color !== undefined ? { effectColor: patch.color } : {}),
                      ...(patch.intensity !== undefined ? { effectIntensity: patch.intensity } : {}),
                    })
                  }
                />
                <EffectControls
                  label="Efeito 2"
                  style={draft.effect2Style}
                  color={draft.effect2Color}
                  intensity={draft.effect2Intensity}
                  fallback="#7dd3fc"
                  onChange={(patch) =>
                    update({
                      ...(patch.style !== undefined ? { effect2Style: patch.style } : {}),
                      ...(patch.color !== undefined ? { effect2Color: patch.color } : {}),
                      ...(patch.intensity !== undefined ? { effect2Intensity: patch.intensity } : {}),
                    })
                  }
                />
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-mist/35">
                Combine dois efeitos na mesma moldura. Use 0 para apagar um deles.
              </p>
            </div>

            {draft.access === "time" && (
              <div>
                <label className="field-label" htmlFor="frame-days">Dias para liberar</label>
                <input
                  id="frame-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={draft.unlockDays ?? 30}
                  onChange={(event) => update({ unlockDays: clamp(Number(event.target.value) || 1, 1, 3650) })}
                  className="field !py-2.5 !text-sm"
                />
              </div>
            )}

            <div>
              <label className="field-label" htmlFor="frame-description">Descrição</label>
              <textarea
                id="frame-description"
                value={draft.description}
                maxLength={300}
                onChange={(event) => update({ description: event.target.value })}
                rows={3}
                className="field min-h-20 resize-y !py-2.5 !text-sm"
                placeholder="Conte a história dessa moldura…"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-white/[0.06] px-4 py-3.5">
            <Button
              variant="gold"
              onClick={save}
              disabled={saving || uploading || !draft.sourceUrl || !dirty}
              className="w-full"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {saving ? "Publicando…" : draft.id ? "Salvar e publicar" : "Criar e publicar"}
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={revert} disabled={!dirty || saving} className="flex-1 !py-2 !text-[11px]">
                <RotateCcw size={12} /> Reverter
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  update({
                    offsetX: 0,
                    offsetY: 0,
                    scale: DEFAULTS.scale,
                    stretchX: DEFAULTS.stretchX,
                    stretchY: DEFAULTS.stretchY,
                  });
                }}
                disabled={saving}
                className="flex-1 !py-2 !text-[11px]"
              >
                <Crosshair size={12} /> Padrão
              </Button>
            </div>
            <p className="text-center text-[10px] leading-relaxed text-mist/30">
              Ao salvar, a arte é regerada no canvas oficial de 1200px e entra no ar imediatamente.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
