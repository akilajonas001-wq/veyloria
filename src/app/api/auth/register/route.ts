import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { one, query, transaction } from "@/lib/db";
import { ApiError, jsonError, parseBody } from "@/lib/api";
import { createSession } from "@/lib/auth";
import { getClientInfo } from "@/lib/auth";
import { checkActionRate } from "@/lib/rate-limit";

const schema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "O nome de usuário deve ter pelo menos 3 caracteres.")
    .max(24, "O nome de usuário deve ter no máximo 24 caracteres.")
    .regex(/^[A-Za-z0-9_]+$/, "Use apenas letras, números e sublinhado (_)."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  password: z
    .string()
    .min(8, "A senha deve ter pelo menos 8 caracteres.")
    .max(200, "A senha é longa demais."),
  confirmPassword: z.string(),
});

export async function POST(request: Request) {
  try {
    const data = await parseBody(request, schema);
    if (data.password !== data.confirmPassword) {
      throw new ApiError(422, "As senhas não coincidem.");
    }
    const { ip } = await getClientInfo();
    checkActionRate(`register:${ip}`, 10, 15 * 60_000);

    const existing = await one<{ username: string; email: string }>(
      "SELECT username, email FROM users WHERE username = $1 OR email = $2 LIMIT 1",
      [data.username, data.email]
    );
    if (existing) {
      if (String(existing.username).toLowerCase() === data.username.toLowerCase()) {
        throw new ApiError(409, "Este nome de usuário já está em uso.");
      }
      throw new ApiError(409, "Este e-mail já está cadastrado.");
    }

    const hash = await bcrypt.hash(data.password, 12);
    const user = await transaction(async (client) => {
      const result = await client.query<{ id: string; username: string }>(
        "INSERT INTO users (username, email, password_hash) VALUES ($1,$2,$3) RETURNING id, username",
        [data.username, data.email, hash]
      );
      const created = result.rows[0];
      await client.query(
        `INSERT INTO rpg_sheets (user_id, name, is_default, data, content)
         VALUES ($1, 'Ficha geral', true, $2, $3)
         ON CONFLICT DO NOTHING`,
        [created.id, JSON.stringify({ character_name: data.username, additional: "" }), `[c]${data.username}`]
      );
      return created;
    });

    await createSession(user.id, true);
    await query(
      `INSERT INTO notifications (user_id, type, title, body, data)
       VALUES ($1, 'system', 'Bem-vindo a Veyloria', 'Seu perfil está pronto. Personalize sua história, encontre aliados e crie sua primeira sala.', $2)`,
      [user.id, JSON.stringify({ onboarding: true })]
    );
    await query(
      `INSERT INTO events (user_id, type, payload) VALUES ($1, 'notification', '{}'::jsonb)`,
      [user.id]
    );

    return NextResponse.json({ ok: true, username: user.username }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
