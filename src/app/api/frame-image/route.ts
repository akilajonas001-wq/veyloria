import { NextResponse } from "next/server";
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Miniatura sob demanda das artes de moldura.
 *
 * A moldura completa tem 1200px, mas no cabeçalho ela aparece com ~70px. Em
 * vez de baixar o arquivo inteiro em todas as páginas, o site aponta o srcset
 * para cá e cada tamanho é gerado uma única vez e cacheado para sempre (o nome
 * do arquivo inclui um UUID, então o conteúdo nunca muda).
 */
export const dynamic = "force-dynamic";

const ROOT = path.resolve(process.cwd(), "public", "uploads", "frames");
type CacheEntry = { buffer: Buffer; contentType: string };
const cache = new Map<string, CacheEntry>();
const MAX_CACHE = 160;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const source = (params.get("src") ?? "").trim();
  const width = Math.round(Number(params.get("w")));

  if (!source.startsWith("/uploads/frames/") || !Number.isFinite(width) || width < 32 || width > 1600) {
    return new NextResponse("Parâmetros inválidos.", { status: 400 });
  }

  const relative = decodeURIComponent(source.split("?")[0].replace(/^\/uploads\/frames\//, ""));
  if (!relative || relative.includes("..") || relative.includes("/")) {
    return new NextResponse("Caminho inválido.", { status: 400 });
  }
  const file = path.join(ROOT, relative);
  if (!file.startsWith(`${ROOT}${path.sep}`)) {
    return new NextResponse("Caminho inválido.", { status: 400 });
  }

  const key = `${relative}|${width}`;
  const cached = cache.get(key);
  if (cached) {
    return new NextResponse(new Uint8Array(cached.buffer), {
      headers: {
        "content-type": cached.contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  }

  let input: Buffer;
  try {
    input = await fs.readFile(file);
  } catch {
    return new NextResponse("Imagem não encontrada.", { status: 404 });
  }

  try {
    const output = await sharp(input)
      .resize({ width, withoutEnlargement: true, kernel: "lanczos3" })
      .webp({ quality: 88, alphaQuality: 100, effort: 4 })
      .toBuffer();

    if (cache.size >= MAX_CACHE) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    const entry = { buffer: output, contentType: "image/webp" };
    cache.set(key, entry);

    return new NextResponse(new Uint8Array(output), {
      headers: {
        "content-type": "image/webp",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Não foi possível processar a imagem.", { status: 422 });
  }
}
