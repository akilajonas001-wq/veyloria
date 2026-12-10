/**
 * Malha (proporção) das molduras de perfil.
 *
 * A arte é deformada a partir do centro do furo: tudo o que está dentro do
 * raio do furo (300px no canvas de 1200px) fica intacto. Fora dele existe:
 *
 *  - um esticamento global em X/Y (a moldura fica mais fina, grossa, larga
 *    ou alta sem perder o círculo do avatar);
 *  - pontos de deformação livre: cada ponto puxa a região ao redor dele com
 *    uma queda suave, permitindo "esculpir" cantos, ornamentos e assimetrias.
 *
 * O mesmo módulo é usado pelo servidor (bake do PNG/WebP) e pelo estúdio
 * (prévia ao vivo), então o que o fundador vê é exatamente o que é salvo.
 */

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export const FRAME_STRETCH_MIN = 0.6;
export const FRAME_STRETCH_MAX = 1.4;
export const FRAME_MESH_VERSION = 2;
export const FRAME_PIN_RADIUS_MIN = 0.08;
export const FRAME_PIN_RADIUS_MAX = 0.9;
export const FRAME_PIN_DELTA_MAX = 1.4;
export const FRAME_MAX_PINS = 40;

/** Limite de exibição do canvas. Evita imagens gigantes em zoom extremo. */
const MAX_DISPLAY = 3.2;
/** Folga transparente ao redor da arte para o anti-aliasing respirar. */
const PAD_AVATAR = 0.015;
/** Raio do furo em unidades de diâmetro do avatar (0.5 = metade). */
export const FRAME_HOLE_RADIUS = 0.5;

export type FrameMeshPin = {
  /** Centro original do ponto, em diâmetros de avatar (0 = centro do furo). */
  x: number;
  y: number;
  /** Deslocamento aplicado à região. */
  dx: number;
  dy: number;
  /** Raio de influência, em diâmetros de avatar. */
  r: number;
};

export type FrameMeshData = {
  v: number;
  stretchX: number;
  stretchY: number;
  pins: FrameMeshPin[];
};

export type FrameMeshInput = {
  scale: number;
  offsetX: number;
  offsetY: number;
  /** Altura / largura da arte original. */
  ratio: number;
  stretchX?: number | null;
  stretchY?: number | null;
  pins?: FrameMeshPin[] | null;
  /** Raio máximo da arte (normalizado pela largura original). */
  maxRadius?: number | null;
  /** Meia-extensão horizontal da arte (normalizada pela largura original). */
  maxX?: number | null;
  /** Meia-extensão vertical da arte (normalizada pela largura original). */
  maxY?: number | null;
};

export type FrameMeshGeometry = {
  stretchX: number;
  stretchY: number;
  /** Quantos diâmetros de avatar o canvas final ocupa. */
  display: number;
  /** Meia-largura visível da moldura em diâmetros de avatar (para os handles). */
  halfX: number;
  /** Meia-altura visível da moldura em diâmetros de avatar (para os handles). */
  halfY: number;
};

export function clampStretch(value: number | null | undefined) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 1;
  return Math.min(FRAME_STRETCH_MAX, Math.max(FRAME_STRETCH_MIN, numeric));
}

export function clampPin(pin: Partial<FrameMeshPin> | null | undefined): FrameMeshPin {
  const num = (value: unknown, fallback = 0) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
  };
  return {
    x: clamp(num(pin?.x), -3, 3),
    y: clamp(num(pin?.y), -3, 3),
    dx: clamp(num(pin?.dx), -FRAME_PIN_DELTA_MAX, FRAME_PIN_DELTA_MAX),
    dy: clamp(num(pin?.dy), -FRAME_PIN_DELTA_MAX, FRAME_PIN_DELTA_MAX),
    r: clamp(num(pin?.r, 0.3), FRAME_PIN_RADIUS_MIN, FRAME_PIN_RADIUS_MAX),
  };
}

/** Lê a malha do banco (jsonb, texto JSON ou o formato antigo de dois eixos). */
export function parseFrameMesh(value: unknown): FrameMeshData {
  let raw: unknown = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = null;
    }
  }
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pinsRaw = Array.isArray(source.pins) ? source.pins : [];
  const pins = pinsRaw
    .slice(0, FRAME_MAX_PINS)
    .map((pin) => clampPin(pin as Partial<FrameMeshPin>));
  return {
    v: FRAME_MESH_VERSION,
    stretchX: clampStretch(source.stretchX as number | null | undefined),
    stretchY: clampStretch(source.stretchY as number | null | undefined),
    pins,
  };
}

export function emptyMesh(): FrameMeshData {
  return { v: FRAME_MESH_VERSION, stretchX: 1, stretchY: 1, pins: [] };
}

export function meshIsActive(mesh: Pick<FrameMeshData, "stretchX" | "stretchY" | "pins">) {
  return mesh.stretchX !== 1 || mesh.stretchY !== 1 || mesh.pins.length > 0;
}

function safeExtent(value: number | null | undefined) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

/**
 * Geometria da malha em unidades de "diâmetro do avatar" (1 = 600px).
 *
 * `maxRadius` e companhia são medidos na arte original e normalizados pela
 * largura dela. Pontos de deformação também podem empurrar a arte para fora,
 * então entram no cálculo do canvas exibido.
 */
export function frameMeshGeometry(input: FrameMeshInput): FrameMeshGeometry {
  const scale = Number.isFinite(input.scale) ? input.scale : 2;
  const ratio = Number.isFinite(input.ratio) && input.ratio > 0 ? input.ratio : 1;
  const stretchX = clampStretch(input.stretchX);
  const stretchY = clampStretch(input.stretchY);
  const pins = input.pins ?? [];

  const offsetXA = (Number.isFinite(input.offsetX) ? input.offsetX : 0) / 100;
  const offsetYA = (Number.isFinite(input.offsetY) ? input.offsetY : 0) / 100;

  const maxX = (safeExtent(input.maxX) || 0.5) * scale;
  const maxY = (safeExtent(input.maxY) || 0.5 * ratio) * scale;
  const maxRadius = (safeExtent(input.maxRadius) || Math.hypot(0.5, 0.5 * ratio)) * scale;

  const radialHalfX = 0.5 + Math.max(0, maxX + Math.abs(offsetXA) - 0.5) * stretchX;
  const radialHalfY = 0.5 + Math.max(0, maxY + Math.abs(offsetYA) - 0.5) * stretchY;
  const radialReached = 0.5 + Math.max(0, maxRadius + Math.hypot(offsetXA, offsetYA) - 0.5) *
    Math.max(stretchX, stretchY);

  let pinHalfX = 0;
  let pinHalfY = 0;
  let pinReached = 0;
  for (const pin of pins) {
    const px = Math.abs(pin.x) + Math.abs(pin.dx);
    const py = Math.abs(pin.y) + Math.abs(pin.dy);
    if (px > pinHalfX) pinHalfX = px;
    if (py > pinHalfY) pinHalfY = py;
    const reached = Math.hypot(pin.x + pin.dx, pin.y + pin.dy);
    if (reached > pinReached) pinReached = reached;
  }

  const halfX = Math.max(radialHalfX, pinHalfX + 0.03);
  const halfY = Math.max(radialHalfY, pinHalfY + 0.03);
  const reached = Math.max(radialReached, pinReached + 0.03);

  // O canvas nunca fica menor que o histórico de 200% e cresce só o necessário
  // para a moldura deformada não ser cortada.
  const display = Math.min(MAX_DISPLAY, Math.max(2, 2 * (reached + PAD_AVATAR)));

  return { stretchX, stretchY, display, halfX, halfY };
}

export type WarpOptions = {
  /** Centro do furo, em pixels. */
  center: number;
  /** Raio do furo, em pixels. */
  radius: number;
  stretchX: number;
  stretchY: number;
  /** Deformações livres, em diâmetros de avatar. */
  pins?: FrameMeshPin[] | null;
};

type PreparedPin = {
  cx: number;
  cy: number;
  dx: number;
  dy: number;
  r2: number;
};

function preparePins(pins: FrameMeshPin[] | null | undefined, center: number, ppu: number): PreparedPin[] {
  if (!pins || pins.length === 0) return [];
  return pins.slice(0, FRAME_MAX_PINS).map((pin) => {
    const r = clamp(pin.r, FRAME_PIN_RADIUS_MIN, FRAME_PIN_RADIUS_MAX) * ppu;
    return {
      cx: center + pin.x * ppu,
      cy: center + pin.y * ppu,
      dx: clamp(pin.dx, -FRAME_PIN_DELTA_MAX, FRAME_PIN_DELTA_MAX) * ppu,
      dy: clamp(pin.dy, -FRAME_PIN_DELTA_MAX, FRAME_PIN_DELTA_MAX) * ppu,
      r2: r * r,
    };
  });
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Aplica a malha em um buffer RGBA quadrado.
 *
 * A inversa radial é: um pixel de destino a uma distância `d` do centro vem de
 * `R + (d - R) / h(θ)`, onde `h(θ)` combina o esticamento X/Y. Depois somamos o
 * deslocamento dos pontos livres. O círculo do furo (`d = R`) é ponto fixo e a
 * área interna é protegida, então ele nunca deforma.
 */
export function warpFramePixels(
  source: Uint8Array | Uint8ClampedArray,
  size: number,
  options: WarpOptions
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(size * size * 4);
  const { center, radius } = options;
  const stretchX = clampStretch(options.stretchX);
  const stretchY = clampStretch(options.stretchY);
  const pins = preparePins(options.pins, center, radius * 2);
  const hasPins = pins.length > 0;

  // Sem deformação: cópia direta (também evita reamostrar a arte à toa).
  if (stretchX === 1 && stretchY === 1 && !hasPins) {
    const copy = new Uint8ClampedArray(source.length);
    copy.set(source);
    return copy;
  }

  const maxIndex = size - 1;
  const ppu = radius * 2;
  const maxDisplacement = ppu * 1.1;

  for (let y = 0; y < size; y += 1) {
    const dy = y - center;
    for (let x = 0; x < size; x += 1) {
      const dx = x - center;
      const distance = Math.sqrt(dx * dx + dy * dy);
      let srcX: number;
      let srcY: number;

      if (distance <= radius || distance === 0) {
        srcX = x;
        srcY = y;
      } else {
        const cos = dx / distance;
        const sin = dy / distance;
        const combinedX = stretchX * cos;
        const combinedY = stretchY * sin;
        const factor = Math.sqrt(combinedX * combinedX + combinedY * combinedY);
        const sourceDistance = radius + (distance - radius) / (factor || 1);
        srcX = center + cos * sourceDistance;
        srcY = center + sin * sourceDistance;
      }

      if (hasPins) {
        let offsetX = 0;
        let offsetY = 0;
        let weightSum = 0;
        for (let i = 0; i < pins.length; i += 1) {
          const pin = pins[i];
          const pdx = x - pin.cx;
          const pdy = y - pin.cy;
          const d2 = pdx * pdx + pdy * pdy;
          if (d2 >= pin.r2) continue;
          const t = 1 - d2 / pin.r2;
          const weight = t * t;
          offsetX += weight * pin.dx;
          offsetY += weight * pin.dy;
          weightSum += weight;
        }
        if (weightSum > 0) {
          // O furo fica intacto: o deslocamento só aparece fora da borda.
          const guard = smoothstep(0.5, 0.62, distance / ppu);
          const divisor = weightSum > 1 ? weightSum : 1;
          let moveX = (offsetX / divisor) * guard;
          let moveY = (offsetY / divisor) * guard;
          const magnitude = Math.sqrt(moveX * moveX + moveY * moveY);
          if (magnitude > maxDisplacement) {
            const scale = maxDisplacement / magnitude;
            moveX *= scale;
            moveY *= scale;
          }
          srcX -= moveX;
          srcY -= moveY;
        }
      }

      const out = (y * size + x) * 4;
      if (srcX < 0 || srcY < 0 || srcX > maxIndex || srcY > maxIndex) continue;

      const x0 = srcX | 0;
      const y0 = srcY | 0;
      const x1 = x0 < maxIndex ? x0 + 1 : x0;
      const y1 = y0 < maxIndex ? y0 + 1 : y0;
      const fx = srcX - x0;
      const fy = srcY - y0;
      const i00 = (y0 * size + x0) * 4;
      const i10 = (y0 * size + x1) * 4;
      const i01 = (y1 * size + x0) * 4;
      const i11 = (y1 * size + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const a00 = source[i00 + 3] * w00;
      const a10 = source[i10 + 3] * w10;
      const a01 = source[i01 + 3] * w01;
      const a11 = source[i11 + 3] * w11;
      const alpha = a00 + a10 + a01 + a11;

      if (alpha <= 0.5) continue;

      // Cor pré-multiplicada evita halos escuros nas bordas transparentes.
      output[out] =
        (source[i00] * a00 + source[i10] * a10 + source[i01] * a01 + source[i11] * a11) / alpha;
      output[out + 1] =
        (source[i00 + 1] * a00 + source[i10 + 1] * a10 + source[i01 + 1] * a01 + source[i11 + 1] * a11) / alpha;
      output[out + 2] =
        (source[i00 + 2] * a00 + source[i10 + 2] * a10 + source[i01 + 2] * a01 + source[i11 + 2] * a11) / alpha;
      output[out + 3] = alpha;
    }
  }

  return output;
}

/**
 * Deslocamento dos pontos em um ponto já deformado (unidades de diâmetro).
 * Usado pelo desenho da malha no estúdio.
 */
export function pinDisplacementAt(
  x: number,
  y: number,
  pins: FrameMeshPin[] | null | undefined
): { x: number; y: number } {
  if (!pins || pins.length === 0) return { x: 0, y: 0 };
  let offsetX = 0;
  let offsetY = 0;
  let weightSum = 0;
  for (const pin of pins) {
    const deltaX = x - pin.x;
    const deltaY = y - pin.y;
    const d2 = deltaX * deltaX + deltaY * deltaY;
    const r = clamp(pin.r, FRAME_PIN_RADIUS_MIN, FRAME_PIN_RADIUS_MAX);
    if (d2 >= r * r) continue;
    const t = 1 - d2 / (r * r);
    const weight = t * t;
    offsetX += weight * pin.dx;
    offsetY += weight * pin.dy;
    weightSum += weight;
  }
  const divisor = weightSum > 1 ? weightSum : 1;
  const guard = smoothstep(0.5, 0.62, Math.hypot(x, y));
  return { x: (offsetX / divisor) * guard, y: (offsetY / divisor) * guard };
}

/**
 * Mapeia um ponto da arte original para onde ele aparece depois da malha.
 * Aproximação suficiente para desenhar a grade de controle no estúdio.
 */
export function warpForwardPoint(
  x: number,
  y: number,
  options: Pick<WarpOptions, "stretchX" | "stretchY" | "pins">
) {
  const stretchX = clampStretch(options.stretchX);
  const stretchY = clampStretch(options.stretchY);
  const distance = Math.hypot(x, y);
  let tx = x;
  let ty = y;
  if (distance > FRAME_HOLE_RADIUS && distance > 0) {
    const cos = x / distance;
    const sin = y / distance;
    const combinedX = stretchX * cos;
    const combinedY = stretchY * sin;
    const factor = Math.sqrt(combinedX * combinedX + combinedY * combinedY) || 1;
    const target = FRAME_HOLE_RADIUS + (distance - FRAME_HOLE_RADIUS) * factor;
    tx = cos * target;
    ty = sin * target;
  }
  const move = pinDisplacementAt(tx, ty, options.pins);
  return { x: tx + move.x, y: ty + move.y };
}

export type FrameWarpGridLine = { points: Array<{ x: number; y: number }> };

/**
 * Grade 9×9 já deformada, em unidades de diâmetro de avatar. Serve para o
 * fundador enxergar a malha "puxando" a arte em tempo real.
 */
export function frameWarpGrid(
  options: Pick<WarpOptions, "stretchX" | "stretchY" | "pins">,
  half = 1.05,
  steps = 8
): FrameWarpGridLine[] {
  const lines: FrameWarpGridLine[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = -half + (i / steps) * half * 2;
    const vertical: FrameWarpGridLine = { points: [] };
    const horizontal: FrameWarpGridLine = { points: [] };
    for (let j = 0; j <= steps; j += 1) {
      const s = -half + (j / steps) * half * 2;
      vertical.points.push(warpForwardPoint(t, s, options));
      horizontal.points.push(warpForwardPoint(s, t, options));
    }
    lines.push(vertical, horizontal);
  }
  return lines;
}

/**
 * Meia-extensão de uma arte transparente em coordenadas normalizadas pela
 * largura. Usado com um bitmap pequeno (256px) para descobrir até onde a
 * moldura realmente chega, sem inflar o canvas por causa de cantos vazios.
 */
export function measureOpaqueArt(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
) {
  const channels = 4;
  let maxX = 0;
  let maxY = 0;
  let maxRadius = 0;
  const centerX = width / 2;
  const centerY = height / 2;
  const threshold = 12;
  for (let y = 0; y < height; y += 1) {
    const dy = y - centerY;
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * channels + 3] <= threshold) continue;
      const dx = x - centerX;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absX > maxX) maxX = absX;
      if (absY > maxY) maxY = absY;
      const radius = Math.sqrt(dx * dx + dy * dy);
      if (radius > maxRadius) maxRadius = radius;
    }
  }
  return {
    maxX: maxX / width,
    maxY: maxY / width,
    maxRadius: maxRadius / width,
  };
}
