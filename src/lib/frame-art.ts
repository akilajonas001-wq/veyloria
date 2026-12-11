import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "@/lib/api";
import {
  FRAME_STRETCH_MAX,
  FRAME_STRETCH_MIN,
  frameMeshGeometry,
  measureOpaqueArt,
  type FrameMeshPin,
  warpFramePixels,
} from "@/lib/frame-mesh";

export { FRAME_STRETCH_MAX, FRAME_STRETCH_MIN };

/**
 * Geometria da arte de uma moldura de perfil.
 *
 * O canvas servido ao site é quadrado e o furo do avatar ocupa a metade
 * central. `scale` é o tamanho da arte em múltiplos do diâmetro do avatar
 * (2 = 200%, o padrão histórico), e os offsets são percentuais do diâmetro do
 * avatar. Assim o enquadramento escolhido no estúdio é idêntico em qualquer
 * tamanho de avatar.
 *
 * A densidade histórica era 600px por diâmetro de avatar (canvas de 1200px).
 * Ela continua sendo o piso, mas o bake cresce quando a arte original tem mais
 * pixels do que esse canvas (ou quando o esticamento/malha amplia a arte), para
 * que editar uma moldura nunca reduza o detalhe da arte enviada.
 */
export const FRAME_CANVAS = 1200;
export const FRAME_AVATAR = 600;

/** Pixels por diâmetro de avatar no canvas final (piso histórico). */
const FRAME_DENSITY = 600;
/** Teto de densidade: evita canvases enormes em zooms extremos. */
const FRAME_DENSITY_MAX = 1000;

/**
 * Densidade de saída capaz de manter o detalhe da arte original.
 *
 * `sourceWidth` é a largura do arquivo enviado. A arte é desenhada com
 * `scale` diâmetros de avatar de largura; se `sourceWidth / scale` for maior
 * que 600, o canvas histórico estaria reduzindo a arte. O esticamento em X/Y
 * amplia a arte depois, então entra como multiplicador. O resultado fica entre
 * o piso histórico e o teto de segurança.
 */
function frameDensity(sourceWidth: number, scale: number, stretchX: number, stretchY: number) {
  const magnification = Math.max(1, stretchX, stretchY);
  const native = (sourceWidth / Math.max(0.01, scale)) * magnification;
  const rounded = Math.ceil(native / 50) * 50;
  return Math.min(FRAME_DENSITY_MAX, Math.max(FRAME_DENSITY, rounded));
}

export type FrameArtTransform = {
  scale: number;
  offsetX: number;
  offsetY: number;
  /** Proporção independente de cada eixo (1 = sem deformação). */
  stretchX?: number;
  stretchY?: number;
  /** Deformações livres aplicadas depois do esticamento global. */
  pins?: FrameMeshPin[];
};

const UPLOAD_ROOT = path.resolve(process.cwd(), "public", "uploads");

export function resolveUploadPath(url: string) {
  if (!url.startsWith("/uploads/")) {
    throw new ApiError(400, "A imagem precisa ter sido enviada para o site.");
  }
  const relative = decodeURIComponent(url.split("?")[0].replace(/^\/uploads\//, ""));
  const full = path.resolve(UPLOAD_ROOT, relative);
  if (!full.startsWith(`${UPLOAD_ROOT}${path.sep}`)) {
    throw new ApiError(400, "Caminho de imagem inválido.");
  }
  return full;
}

export async function saveFrameArt(buffer: Buffer, slug: string, extension = "webp") {
  const dir = path.join(UPLOAD_ROOT, "frames");
  await fs.mkdir(dir, { recursive: true });
  const safeSlug = slug.replace(/[^a-z0-9-]/g, "").slice(0, 40) || "moldura";
  const name = `${safeSlug}-${randomUUID()}.${extension}`;
  await fs.writeFile(path.join(dir, name), buffer, { flag: "wx" });
  return `/uploads/frames/${name}`;
}

type Analysis = {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  radius: number;
  scale: number;
  offsetX: number;
  offsetY: number;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function quartileSpread(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  return q3 - q1;
}

/**
 * Encontra o círculo do furo (a área transparente onde a foto aparece).
 *
 * A busca escolhe o centro que deixa a borda interna o mais circular
 * possível, ignorando ornamentos que invadem o furo (coroas, caveiras,
 * chapéus) através do intervalo interquartil dos raios.
 */
async function analyzeAlpha(file: string): Promise<Analysis> {
  const image = sharp(file);
  const meta = await image.metadata();
  if (!meta.width || !meta.height) throw new ApiError(400, "Não foi possível ler a imagem.");

  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const channels = info.channels;

  const hasHole = (() => {
    for (let i = 3; i < data.length; i += channels) {
      if (data[i] < 16) return true;
    }
    return false;
  })();
  if (!hasHole) {
    throw new ApiError(
      422,
      "A arte precisa ter fundo transparente no centro. Envie um PNG com o furo transparente."
    );
  }

  const maxRadius = Math.floor(Math.min(width, height) / 2) - 6;
  const angles: number[] = [];
  for (let deg = 0; deg < 360; deg += 10) angles.push((deg * Math.PI) / 180);
  const dirs = angles.map((angle) => [Math.cos(angle), Math.sin(angle)] as const);

  const radiiAt = (cx: number, cy: number, step: number) => {
    const radii: number[] = [];
    for (const [cos, sin] of dirs) {
      for (let r = 6; r < maxRadius; r += step) {
        const x = (cx + r * cos) | 0;
        const y = (cy + r * sin) | 0;
        if (x < 0 || y < 0 || x >= width || y >= height) break;
        if (data[(y * width + x) * channels + 3] >= 128) {
          radii.push(r);
          break;
        }
      }
    }
    return radii;
  };

  let best = { score: Number.POSITIVE_INFINITY, cx: width / 2, cy: height / 2 };
  const limit = Math.min(120, Math.floor(Math.min(width, height) / 4));
  for (let dy = -limit; dy <= limit; dy += 8) {
    for (let dx = -limit; dx <= limit; dx += 8) {
      const radii = radiiAt(width / 2 + dx, height / 2 + dy, 4);
      if (radii.length < 20) continue;
      const score = quartileSpread(radii);
      if (score < best.score) best = { score, cx: width / 2 + dx, cy: height / 2 + dy };
    }
  }

  for (let dy = -8; dy <= 8; dy += 2) {
    for (let dx = -8; dx <= 8; dx += 2) {
      const radii = radiiAt(best.cx + dx, best.cy + dy, 2);
      if (radii.length < 20) continue;
      const score = quartileSpread(radii);
      if (score < best.score) best = { score, cx: best.cx + dx, cy: best.cy + dy };
    }
  }

  const fineDirs: (readonly [number, number])[] = [];
  for (let deg = 0; deg < 360; deg += 5) {
    const angle = (deg * Math.PI) / 180;
    fineDirs.push([Math.cos(angle), Math.sin(angle)] as const);
  }
  const fineRadii: number[] = [];
  for (const [cos, sin] of fineDirs) {
    for (let r = 6; r < maxRadius; r += 2) {
      const x = (best.cx + r * cos) | 0;
      const y = (best.cy + r * sin) | 0;
      if (x < 0 || y < 0 || x >= width || y >= height) break;
      if (data[(y * width + x) * channels + 3] >= 128) {
        fineRadii.push(r);
        break;
      }
    }
  }
  const radius = median(fineRadii);
  if (!Number.isFinite(radius) || radius < 20) {
    throw new ApiError(422, "Não foi possível identificar o furo da moldura nesta arte.");
  }

  let scale = width / (2 * radius);
  scale = Math.min(6, Math.max(0.25, Number(scale.toFixed(3))));
  const factor = (scale * FRAME_AVATAR) / width;
  const offsetX = Number((((width / 2 - best.cx) * factor) / (FRAME_AVATAR / 100)).toFixed(2));
  const offsetY = Number((((height / 2 - best.cy) * factor) / (FRAME_AVATAR / 100)).toFixed(2));

  return {
    width,
    height,
    centerX: Number(best.cx.toFixed(1)),
    centerY: Number(best.cy.toFixed(1)),
    radius: Number(radius.toFixed(1)),
    scale,
    offsetX,
    offsetY,
  };
}

export async function fitFrameArt(url: string): Promise<Analysis> {
  return analyzeAlpha(resolveUploadPath(url));
}

/**
 * Mede até onde a arte realmente chega. Usa uma miniatura de 256px, então é
 * barato o bastante para rodar a cada salvamento e evita inflar o canvas por
 * causa dos cantos transparentes.
 */
async function measureFrameArt(file: string, ratio: number) {
  const width = 256;
  const height = Math.max(1, Math.round(width * ratio));
  const { data, info } = await sharp(file)
    .resize({ width, height, fit: "fill", kernel: "nearest" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return measureOpaqueArt(data, info.width, info.height);
}

/**
 * Gera o PNG servido pelo site a partir da arte original, do enquadramento e
 * da malha. Salvar no estúdio sempre passa por aqui, então o que aparece na
 * prévia é exatamente o que os perfis exibem.
 */
export async function bakeFrameArt(
  url: string,
  transform: FrameArtTransform,
  slug: string
) {
  const file = resolveUploadPath(url);
  const meta = await sharp(file).metadata();
  if (!meta.width || !meta.height) throw new ApiError(400, "Não foi possível ler a imagem.");

  const scale = Math.min(6, Math.max(0.25, transform.scale));
  const stretchX = Math.min(FRAME_STRETCH_MAX, Math.max(FRAME_STRETCH_MIN, transform.stretchX ?? 1));
  const stretchY = Math.min(FRAME_STRETCH_MAX, Math.max(FRAME_STRETCH_MIN, transform.stretchY ?? 1));
  const pins = transform.pins ?? [];
  const ratio = meta.height / meta.width;
  const meshActive = stretchX !== 1 || stretchY !== 1 || pins.length > 0;

  const measured = await measureFrameArt(file, ratio);
  const geometry = frameMeshGeometry({
    scale,
    offsetX: transform.offsetX,
    offsetY: transform.offsetY,
    ratio,
    stretchX,
    stretchY,
    pins,
    ...measured,
  });

  // O canvas é quadrado e representa `display` diâmetros de avatar. A
  // densidade é quantos pixels um diâmetro de avatar ocupa no arquivo final;
  // o site sempre exibe a imagem em `display * 100%` do avatar, então aumentar
  // a densidade só acrescenta detalhe, nunca muda o enquadramento.
  const density = frameDensity(meta.width, scale, stretchX, stretchY);
  const display = meshActive ? geometry.display : 2;
  const size = Math.round(display * density);
  const outputSize = size % 2 === 0 ? size : size + 1;

  if (!meshActive) {
    // Sem deformação: só o enquadramento. Nada de warp, mas a arte entra na
    // densidade calculada acima (e não mais no canvas fixo de 1200px).
    const artWidth = Math.max(1, Math.round(scale * density));
    const artHeight = Math.max(1, Math.round(artWidth * ratio));
    const left = Math.round(outputSize / 2 + transform.offsetX * (density / 100) - artWidth / 2);
    const top = Math.round(outputSize / 2 + transform.offsetY * (density / 100) - artHeight / 2);
    const composed = await composeOnCanvas(file, {
      canvas: outputSize,
      artWidth,
      artHeight,
      left,
      top,
    });
    // WebP com alfa reduz drasticamente o peso sem perda visível.
    const buffer = await sharp(composed).webp({ quality: 92, alphaQuality: 100, effort: 4 }).toBuffer();
    const outputUrl = await saveFrameArt(buffer, slug);
    return { url: outputUrl, width: outputSize, height: outputSize, display };
  }

  // Supersampling 2× enquanto o canvas couber com folga na memória. O warp
  // reamostra a arte; desenhar em 2× e reduzir com Lanczos suaviza as bordas
  // (especialmente quando o esticamento comprime a arte). Acima do limite o
  // próprio canvas já é grande e o 2× custaria memória sem ganho visível.
  const supersample = outputSize <= 1600 ? 2 : 1;
  const hole = density * supersample;
  const work = outputSize * supersample;
  const artWidth = Math.max(1, Math.round(scale * hole));
  const artHeight = Math.max(1, Math.round(artWidth * ratio));
  const left = Math.round(work / 2 + transform.offsetX * (hole / 100) - artWidth / 2);
  const top = Math.round(work / 2 + transform.offsetY * (hole / 100) - artHeight / 2);

  const composed = await composeOnCanvas(file, {
    canvas: work,
    artWidth,
    artHeight,
    left,
    top,
  });

  const { data, info } = await sharp(composed)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const warped = warpFramePixels(data, info.width, {
    center: work / 2,
    radius: hole / 2,
    stretchX,
    stretchY,
    pins,
  });

  let output = sharp(Buffer.from(warped.buffer, warped.byteOffset, warped.byteLength), {
    raw: { width: info.width, height: info.height, channels: 4 },
  });
  if (supersample > 1) {
    output = output.resize({ width: outputSize, height: outputSize, kernel: "lanczos3" });
  }
  const buffer = await output.webp({ quality: 92, alphaQuality: 100, effort: 4 }).toBuffer();

  const outputUrl = await saveFrameArt(buffer, slug);
  return { url: outputUrl, width: outputSize, height: outputSize, display };
}

/**
 * Desenha a arte (redimensionada com Lanczos) sobre um canvas transparente,
 * recortando o que passar das bordas.
 */
async function composeOnCanvas(
  file: string,
  options: { canvas: number; artWidth: number; artHeight: number; left: number; top: number }
) {
  const { canvas, artWidth, artHeight, left, top } = options;
  let art = await sharp(file)
    .resize({ width: artWidth, height: artHeight, fit: "fill", kernel: "lanczos3" })
    .png()
    .toBuffer();

  const startX = Math.max(0, left);
  const startY = Math.max(0, top);
  const endX = Math.min(canvas, left + artWidth);
  const endY = Math.min(canvas, top + artHeight);

  const pieces: { input: Buffer; left: number; top: number }[] = [];
  if (endX > startX && endY > startY) {
    if (startX !== left || startY !== top || endX - startX !== artWidth || endY - startY !== artHeight) {
      art = await sharp(art)
        .extract({
          left: startX - left,
          top: startY - top,
          width: endX - startX,
          height: endY - startY,
        })
        .png()
        .toBuffer();
    }
    pieces.push({ input: art, left: startX, top: startY });
  }

  return sharp({
    create: {
      width: canvas,
      height: canvas,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(pieces)
    .png({ compressionLevel: 3 })
    .toBuffer();
}
