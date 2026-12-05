import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { ApiError, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { currentSessionTokenHash } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { checkActionRate } from "@/lib/rate-limit";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("updateAccount"),
    username: z.string().optional(),
    email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").optional(),
    currentPassword: z.string().min(1, "Confirme sua senha atual.").max(200),
  }),
  z.object({
    action: z.literal("changePassword"),
    currentPassword: z.string().min(1, "Informe sua senha atual.").max(200),
    newPassword: z.string().min(8, "A nova senha deve ter pelo menos 8 caracteres.").max(200),
    confirmPassword: z.string(),
  }),
  z.object({ action: z.literal("logoutOthers") }),
]);

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);
    checkActionRate(`account:${user.id}`, 12, 15 * 60_000);

    const stored = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [user.id]);
    if (!stored) throw new ApiError(404, "Conta não encontrada.");

    if (data.action === "logoutOthers") {
      const tokenHash = await currentSessionTokenHash();
      await query(
        "UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND ($2::text IS NULL OR token_hash <> $2)",
        [user.id, tokenHash]
      );
      return NextResponse.json({ ok: true });
    }

    const valid = await bcrypt.compare(data.currentPassword, stored.password_hash);
    if (!valid) throw new ApiError(401, "Senha atual incorreta.");

    if (data.action === "changePassword") {
      if (data.newPassword !== data.confirmPassword) throw new ApiError(422, "As novas senhas não coincidem.");
      const same = await bcrypt.compare(data.newPassword, stored.password_hash);
      if (same) throw new ApiError(422, "A nova senha deve ser diferente da atual.");
      const hash = await bcrypt.hash(data.newPassword, 12);
      const tokenHash = await currentSessionTokenHash();
      await query("UPDATE users SET password_hash = $1 WHERE id = $2", [hash, user.id]);
      await query(
        "UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND ($2::text IS NULL OR token_hash <> $2)",
        [user.id, tokenHash]
      );
      return NextResponse.json({ ok: true });
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    let index = 1;

    if (data.username !== undefined && data.username.trim().toLowerCase() !== user.username.toLowerCase()) {
      throw new ApiError(422, "O nome de usuário é permanente e não pode ser alterado.");
    }

    if (data.email !== undefined) {
      const existing = await one<{ id: string }>("SELECT id FROM users WHERE email = $1 AND id <> $2 LIMIT 1", [data.email, user.id]);
      if (existing) throw new ApiError(409, "Este e-mail já está cadastrado.");
      fields.push(`email = $${index}`);
      values.push(data.email);
      index += 1;
    }

    if (!fields.length) throw new ApiError(422, "Nada para atualizar.");

    values.push(user.id);
    await query(`UPDATE users SET ${fields.join(", ")}, updated_at = now() WHERE id = $${index}`, values);

    return NextResponse.json({ ok: true, username: user.username, email: data.email ?? user.email });
  } catch (error) {
    return jsonError(error);
  }
}
