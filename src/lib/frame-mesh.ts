/**
 * Malha (proporção) das molduras de perfil.
 *
 * A arte é deformada radialmente a partir do centro do furo: tudo o que está
 * dentro do raio do furo (300px no canvas de 1200px) fica intacto, e a parte
 * externa é esticada em X e/ou Y. Assim o furo continua perfeitamente circular
 * e do tamanho exato da foto do avatar, enquanto a moldura fica mais fina ou
 * mais grossa.
 *
 * Este módulo é puro (sem `sharp`, sem DOM) para ser usado tanto no servidor
 * (bake do PNG) quanto no estúdio (prévia ao vivo no canvas).
 */

export const FRAME_STRETCH_MIN = 0.6;
export const FRAME_STRETCH_MAX = 1.4;

/** Limite de exibição do canvas. Evita PNGs gigantes em zoom extremo. */
const MAX_DISPLAY = 3.2;
/** Folga transparente ao redor da arte para o anti-aliasing respirar. */
const PAD_AVATAR = 0.015;

export type FrameMesh = {
  stretchX: number;
  stretchY: number;
};

export type FrameMeshInput = {
  scale: number;
  offsetX: number;
  offsetY: number;
  /** Altura / largura da arte original. */
  ratio: number;
  stretchX?: number | null;
  stretchY?: number | null;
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

function safeExtent(value: number | null | undefined) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

/**
 * Geometria da malha em unidades de "diâmetro do avatar" (1 = 600px).
 *
 * `maxRadius` e companhia são medidos na arte original e normalizados pela
 * largura dela. Quando não são informados usamos o retângulo da arte como
 * limite conservador, o que só adiciona uma pequena folga transparente.
 */
export function frameMeshGeometry(input: FrameMeshInput): FrameMeshGeometry {
  const scale = Number.isFinite(input.scale) ? input.scale : 2;
  const ratio = Number.isFinite(input.ratio) && input.ratio > 0 ? input.ratio : 1;
  const stretchX = clampStretch(input.stretchX);
  const stretchY = clampStretch(input.stretchY);

  const offsetXA = (Number.isFinite(input.offsetX) ? input.offsetX : 0) / 100;
  const offsetYA = (Number.isFinite(input.offsetY) ? input.offsetY : 0) / 100;

  const maxX = (safeExtent(input.maxX) || 0.5) * scale;
  const maxY = (safeExtent(input.maxY) || 0.5 * ratio) * scale;
  const maxRadius = (safeExtent(input.maxRadius) || Math.hypot(0.5, 0.5 * ratio)) * scale;

  const halfX = 0.5 + Math.max(0, maxX + Math.abs(offsetXA) - 0.5) * stretchX;
  const halfY = 0.5 + Math.max(0, maxY + Math.abs(offsetYA) - 0.5) * stretchY;
  const reached = 0.5 + Math.max(0, maxRadius + Math.hypot(offsetXA, offsetYA) - 0.5) *
    Math.max(stretchX, stretchY);

  // O canvas nunca fica menor que o histórico de 200% e cresce só o necessário
  // para a moldura esticada não ser cortada.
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
};

/**
 * Aplica a malha em um buffer RGBA quadrado.
 *
 * A inversa é radial: um pixel de destino a uma distância `d` do centro vem de
 * `R + (d - R) / h(θ)`, onde `h(θ)` combina o esticamento X/Y na direção do
 * pixel. O círculo do furo (`d = R`) é ponto fixo, então ele nunca deforma.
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

  // Sem deformação: cópia direta (também evita reamostrar a arte à toa).
  if (stretchX === 1 && stretchY === 1) {
    const copy = new Uint8ClampedArray(source.length);
    copy.set(source);
    return copy;
  }

  // Tabelas por eixo ajudam apenas no caso isotrópico; para o mapa radial
  // precisamos do par (x, y) completo, então calculamos por pixel.
  const maxIndex = size - 1;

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
