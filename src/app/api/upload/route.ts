import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiUser } from "@/lib/api";
import { getMembership } from "@/lib/permissions";
import { saveImage } from "@/lib/storage";
import { isStaff } from "@/lib/api";

const schema = z.object({
  category: z.enum(["avatars", "covers", "room-covers", "room-backgrounds", "subrooms", "messages", "sheets", "frames", "groups"]),
  roomId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Nenhuma imagem enviada." }, { status: 400 });
    }
    const category = String(form.get("category") || "");
    const roomIdRaw = form.get("roomId");
    const parsed = schema.parse({ category, ...(roomIdRaw ? { roomId: String(roomIdRaw) } : {}) });

    if (["room-covers", "room-backgrounds"].includes(parsed.category)) {
      if (!parsed.roomId) return NextResponse.json({ error: "Sala não informada." }, { status: 400 });
      const membership = await getMembership(parsed.roomId, user.id);
      if (membership?.role !== "owner" && !isStaff(user.global_role)) {
        return NextResponse.json({ error: "Apenas o proprietário ou a equipe pode alterar imagens da sala." }, { status: 403 });
      }
    }

    if (parsed.category === "frames" && !isStaff(user.global_role)) {
      return NextResponse.json({ error: "Apenas a equipe pode enviar molduras oficiais." }, { status: 403 });
    }

    if (parsed.category === "groups" && !parsed.roomId) {
      // Room ID não é obrigatório para grupos; a autorização é validada ao
      // anexar a imagem à conversa.
    }

    const url = await saveImage(file, parsed.category, user.id);
    return NextResponse.json({ url }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
