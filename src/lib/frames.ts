import { isStaffRole } from "@/lib/utils";

export type FrameAccess = "free" | "time" | "staff" | "founder" | "grant";

const DAY_MS = 86_400_000;

export const FRAME_ACCESS_LABEL: Record<FrameAccess, string> = {
  free: "Livre",
  time: "Com o tempo",
  staff: "Exclusiva da equipe",
  founder: "Exclusiva do fundador",
  grant: "Concessão do fundador",
};

/**
 * Efeitos temáticos que acompanham as molduras em imagem. O estúdio escolhe o
 * estilo, a cor e a intensidade; o CSS desenha a aura/partículas ao redor da
 * arte sem alterar o PNG oficial.
 */
export const FRAME_EFFECT_STYLES = [
  "none",
  "aura",
  "sparkle",
  "embers",
  "petals",
  "tech",
  "holy",
  "shadow",
] as const;

export type FrameEffectStyle = (typeof FRAME_EFFECT_STYLES)[number];

export const FRAME_EFFECT_LABEL: Record<FrameEffectStyle, string> = {
  none: "Sem efeito",
  aura: "Aura suave",
  sparkle: "Brilhos cintilantes",
  embers: "Brasas ascendentes",
  petals: "Pétalas ao vento",
  tech: "Anel tecnológico",
  holy: "Raios divinos",
  shadow: "Sombra espectral",
};

export const DEFAULT_FRAME_EFFECT: { style: FrameEffectStyle; color: string; intensity: number } = {
  style: "aura",
  color: "#a78bfa",
  intensity: 1,
};

export function parseFrameEffectStyle(value: unknown): FrameEffectStyle {
  return typeof value === "string" && (FRAME_EFFECT_STYLES as readonly string[]).includes(value)
    ? (value as FrameEffectStyle)
    : "none";
}

/** Classes aplicadas ao avatar: o id da moldura carrega a cor e o estilo. */
export function frameEffectCssClass(slug: string, style: FrameEffectStyle) {
  return style === "none"
    ? "frame-exclusive"
    : `frame-exclusive frame-fx-${slug} frame-fx-style-${style}`;
}

export function parseFrameAccess(value: unknown): FrameAccess {
  return value === "time" || value === "staff" || value === "founder" || value === "grant" ? value : "free";
}

export type FrameUnlockState = {
  owned: boolean;
  label: string | null;
  progress: number | null;
};

/**
 * Calcula se uma moldura está liberada para o usuário.
 *
 * Molduras por tempo ignoram `granted`: o que vale é a idade da conta, para que
 * registros antigos de inventário não liberem tudo de uma vez.
 */
export function frameUnlockState(input: {
  access: unknown;
  unlockDays: number | null | undefined;
  createdAt: string | Date | null | undefined;
  role: string;
  granted?: boolean;
}): FrameUnlockState {
  const access = parseFrameAccess(input.access);

  if (access === "free") return { owned: true, label: null, progress: null };

  if (access === "time") {
    const days = Math.max(1, input.unlockDays ?? 1);
    const createdAt = input.createdAt ? new Date(input.createdAt).getTime() : Date.now();
    const ageDays = Math.max(0, (Date.now() - createdAt) / DAY_MS);
    const missing = Math.max(0, Math.ceil(days - ageDays));
    const owned = ageDays >= days;
    return {
      owned,
      label: owned ? null : missing === 1 ? "Falta 1 dia" : `Faltam ${missing} dias`,
      progress: Math.min(1, ageDays / days),
    };
  }

  const granted = Boolean(input.granted);

  if (access === "staff") {
    const owned = granted || isStaffRole(input.role);
    return { owned, label: owned ? null : FRAME_ACCESS_LABEL.staff, progress: null };
  }

  if (access === "founder") {
    const owned = granted || input.role === "platform_owner";
    return { owned, label: owned ? null : FRAME_ACCESS_LABEL.founder, progress: null };
  }

  return { owned: granted, label: granted ? null : FRAME_ACCESS_LABEL.grant, progress: null };
}

/** Mensagem usada quando alguém tenta equipar uma moldura ainda bloqueada. */
export function frameLockedMessage(input: {
  access: unknown;
  unlockDays: number | null | undefined;
  createdAt: string | Date | null | undefined;
  role: string;
  granted?: boolean;
}) {
  const access = parseFrameAccess(input.access);
  const state = frameUnlockState(input);
  if (access === "time") {
    return state.label ? `Esta moldura ainda não está disponível: ${state.label.toLowerCase()}.` : "Esta moldura ainda não está disponível.";
  }
  if (access === "staff") return "Esta moldura é exclusiva da equipe de Veyloria.";
  if (access === "founder") return "Esta moldura é exclusiva do fundador.";
  if (access === "grant") return "Esta moldura só pode ser obtida por concessão de um fundador.";
  return "Esta moldura não está disponível.";
}

export function isExclusiveAccess(value: unknown) {
  const access = parseFrameAccess(value);
  return access === "staff" || access === "founder" || access === "grant";
}

/**
 * Divisões do inventário de molduras.
 *
 * - `traveler`: jornada do viajante, liberada pelo tempo de conta.
 * - `staff`: exclusivas da moderação, administração e fundador.
 * - `dominus`: exclusivas do fundador, que também pode concedê-las a outros.
 */
export type FrameGroup = "traveler" | "staff" | "dominus";

export const FRAME_GROUP_ORDER: FrameGroup[] = ["traveler", "staff", "dominus"];

export const FRAME_GROUP_META: Record<FrameGroup, { label: string; description: string }> = {
  traveler: {
    label: "Jornada do viajante",
    description: "Molduras que se revelam conforme o tempo de conta.",
  },
  staff: {
    label: "Exclusivas da equipe",
    description: "Reservadas à moderação e à administração de Veyloria.",
  },
  dominus: {
    label: "Dominus",
    description: "Molduras dos fundadores. Apenas um fundador pode concedê-las.",
  },
};

/** Descobre a divisão de uma moldura a partir do cargo exigido e da categoria. */
export function frameGroupOf(input: { access: unknown; category: string | null | undefined }): FrameGroup {
  const category = (input.category ?? "").trim().toLowerCase();
  if (category === "dominus") return "dominus";

  const access = parseFrameAccess(input.access);
  if (access === "founder") return "dominus";
  if (access === "staff" || access === "grant") return "staff";
  return "traveler";
}

/**
 * Diz se a divisão deve aparecer para o usuário.
 *
 * Viajantes veem apenas a própria jornada; uma moldura concedida por um
 * fundador abre a divisão correspondente (Exclusivas ou Dominus) mesmo para
 * quem não tem o cargo.
 */
export function canViewFrameGroup(group: FrameGroup, role: string, owned: boolean) {
  if (group === "traveler") return true;
  if (owned) return true;
  if (group === "staff") return isStaffRole(role);
  return role === "platform_owner";
}

