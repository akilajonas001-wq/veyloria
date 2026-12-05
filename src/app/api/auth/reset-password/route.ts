import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { one, transaction } from "@/lib/db";
import { ApiError, jsonError, parseBody } from "@/lib/api";
import { sha256 } from "@/lib/auth";

const schema = z.object({
  token: z.string().min(20, "Token inválido."),
  password: z.string().min(8, "A nova senha deve ter pelo menos 8 caracteres.").max(200),
  confirmPassword: z.string(),
});

export async function POST(request: Request) {
  try {
    const data = await parseBody(request, schema);
    if (data.password !== data.confirmPassword) throw new ApiError(422, "As senhas não coincidem.");

    const reset = await one<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM password_resets
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        LIMIT 1`,
      [sha256(data.token)]
    );
    if (!reset) throw new ApiError(400, "Este link expirou ou já foi utilizado. Solicite outro.");

    const hash = await bcrypt.hash(data.password, 12);
    await transaction(async (client) => {
      await client.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hash, reset.user_id]);
      await client.query("UPDATE password_resets SET used_at = now() WHERE id = $1", [reset.id]);
      await client.query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [reset.user_id]);
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
