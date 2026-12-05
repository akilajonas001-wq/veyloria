import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ApiError } from "@/lib/api";

const MAX_SIZE = 6 * 1024 * 1024;
const CATEGORY_DIRS = new Set([
  "avatars", "covers", "room-covers", "room-backgrounds", "subrooms", "messages", "sheets", "frames", "groups",
]);

type Kind = "jpeg" | "png" | "gif" | "webp";

function detectKind(bytes: Uint8Array): Kind | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "gif";
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "webp";
  return null;
}

const EXT: Record<Kind, string> = { jpeg: "jpg", png: "png", gif: "gif", webp: "webp" };

export async function saveImage(file: File, category: string, userId: string) {
  if (!CATEGORY_DIRS.has(category)) throw new ApiError(400, "Categoria de imagem inválida.");
  if (!file || typeof file.arrayBuffer !== "function") throw new ApiError(400, "Nenhuma imagem enviada.");
  if (file.size === 0) throw new ApiError(400, "O arquivo está vazio.");
  if (file.size > MAX_SIZE) throw new ApiError(413, "A imagem deve ter no máximo 6 MB.");

  const buffer = Buffer.from(await file.arrayBuffer());
  const kind = detectKind(buffer);
  if (!kind) throw new ApiError(415, "Formato inválido. Envie JPG, PNG, GIF ou WebP.");

  const declared = (file.type || "").toLowerCase();
  const validDeclared = declared === "" || declared === `image/${kind}` || (kind === "jpeg" && declared === "image/jpg");
  if (!validDeclared) throw new ApiError(415, "O tipo declarado não corresponde ao conteúdo da imagem.");

  const dir = path.join(process.cwd(), "public", "uploads", category);
  await fs.mkdir(dir, { recursive: true });
  const name = `${userId.slice(0, 8)}-${randomUUID()}.${EXT[kind]}`;
  await fs.writeFile(path.join(dir, name), buffer, { flag: "wx" });
  return `/uploads/${category}/${name}`;
}

export async function deleteImage(url: string | null | undefined) {
  if (!url || !url.startsWith("/uploads/")) return;
  const relative = url.replace(/^\/uploads\//, "");
  const full = path.resolve(process.cwd(), "public", "uploads", relative);
  const root = path.resolve(process.cwd(), "public", "uploads");
  if (!full.startsWith(`${root}${path.sep}`)) return;
  await fs.unlink(full).catch(() => {});
}
