import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireApiUser, isStaff, jsonError } from "@/lib/api";

type Params = { params: Promise<{ file: string }> };

const SAFE_FILE = /^[a-zA-Z0-9-]+\.(?:png|svg)$/;

export async function GET(_request: Request, { params }: Params) {
  try {
    const viewer = await requireApiUser();
    if (!isStaff(viewer.global_role)) {
      return NextResponse.json({ error: "Acesso restrito à equipe." }, { status: 403 });
    }

    const { file } = await params;
    if (!SAFE_FILE.test(file)) {
      return NextResponse.json({ error: "Captura não encontrada." }, { status: 404 });
    }

    const root = path.join(process.cwd(), "storage", "moderation");
    const full = path.join(root, file);
    const buffer = await fs.readFile(full).catch(() => null);
    if (!buffer) {
      return NextResponse.json({ error: "Captura não encontrada." }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": file.endsWith(".svg") ? "image/svg+xml" : "image/png",
        "Cache-Control": "private, max-age=3600",
        "Content-Disposition": `inline; filename="${file}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
