/**
 * Cor de destaque do perfil.
 *
 * O usuário escolhe a cor, mas o nome, o @id e a frase ficam sobre a capa —
 * então a cor é ajustada automaticamente para manter contraste de leitura
 * mesmo quando alguém escolhe um tom muito escuro.
 */

export const DEFAULT_PROFILE_ACCENT = "#d7dcf0";

export const PROFILE_ACCENT_COLORS = [
  "#d7dcf0", // prata
  "#a78bfa", // violeta
  "#7dd3fc", // céu
  "#67e8f9", // ciano
  "#86efac", // verde
  "#fcd34d", // âmbar
  "#d8b56a", // ouro
  "#fda4af", // rosa
  "#fb7185", // coral
  "#f0abfc", // orquídea
  "#e2e8f0", // gelo
  "#ffffff", // branco
] as const;

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeAccent(input: unknown, fallback = DEFAULT_PROFILE_ACCENT): string {
  if (typeof input !== "string") return fallback;
  const value = input.trim();
  if (HEX_RE.test(value)) return value.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`.toLowerCase();
  }
  return fallback;
}

function channelToLinear(value: number) {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

export function contrastRatio(a: string, b: string) {
  const l1 = luminance(normalizeAccent(a));
  const l2 = luminance(normalizeAccent(b));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function mixWhite(hex: string, amount: number) {
  const mix = (start: number) => Math.round(start + (255 - start) * amount);
  const r = mix(parseInt(hex.slice(1, 3), 16));
  const g = mix(parseInt(hex.slice(3, 5), 16));
  const b = mix(parseInt(hex.slice(5, 7), 16));
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

export function hexToRgba(hex: string, alpha: number) {
  const value = normalizeAccent(hex);
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Clareia a cor escolhida até ela ter contraste suficiente sobre o fundo
 * escuro usado atrás da identidade (capa + véu de contraste).
 */
export function readableAccent(input: unknown, background = "#1b1e29", min = 4.5) {
  let color = normalizeAccent(input);
  for (let step = 0; step < 24 && contrastRatio(color, background) < min; step += 1) {
    color = mixWhite(color, 0.06);
  }
  return color;
}

export type ResolvedAccent = {
  /** Cor exatamente como o usuário escolheu. */
  raw: string;
  /** Cor efetivamente usada no texto (pode ter sido clareada). */
  color: string;
  /** true quando o contraste automático precisou clarear a cor. */
  adjusted: boolean;
};

export function resolveProfileAccent(input: unknown): ResolvedAccent {
  const raw = normalizeAccent(input);
  const color = readableAccent(raw);
  return { raw, color, adjusted: color !== raw };
}

/** Estilo de texto com brilho suave que mantém a leitura sobre a capa. */
export function accentTextStyle(input: unknown): React.CSSProperties {
  const { color } = resolveProfileAccent(input);
  return {
    color,
    textShadow: `0 0 1px rgba(0, 0, 0, 0.95), 0 0 3px rgba(0, 0, 0, 0.8), 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 18px ${hexToRgba(color, 0.3)}`,
  };
}
