import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { one, query } from "@/lib/db";
import { ApiError, jsonError, parseBody } from "@/lib/api";
import { createSession, getClientInfo } from "@/lib/auth";
import { checkLoginRate, recordLoginAttempt } from "@/lib/rate-limit";

const schema = z.object({
  identifier: z.string().trim().min(1, "Informe seu e-mail ou nome de usuário.").max(180),
  password: z.string().min(1, "Informe sua senha.").max(200),
  remember: z.boolean().optional().default(false),
});

const DUMMY_HASH = "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.iK2i";

export async function POST(request: Request) {
  try {
    const data = await parseBody(request, schema);
    const { ip } = await getClientInfo();
    await checkLoginRate(data.identifier.toLowerCase(), ip);

    const user = await one<{
      id: string;
      username: string;
      email: string;
      password_hash: string;
      status: string;
      suspended_until: string | null;
      global_role: string;
    }>(
      "SELECT id, username, email, password_hash, status, suspended_until, global_role FROM users WHERE email = $1 OR username = $1 LIMIT 1",
      [data.identifier]
    );

    if (!user) {
      await bcrypt.compare(data.password, DUMMY_HASH);
      await recordLoginAttempt(data.identifier.toLowerCase(), ip, false);
      throw new ApiError(401, "E-mail/usuário ou senha incorretos.");
    }

    const valid = await bcrypt.compare(data.password, user.password_hash);
    if (!valid) {
      await recordLoginAttempt(data.identifier.toLowerCase(), ip, false);
      throw new ApiError(401, "E-mail/usuário ou senha incorretos.");
    }

    if (user.status === "suspended" && user.suspended_until && new Date(user.suspended_until) <= new Date()) {
      await query("UPDATE users SET status = 'active', suspended_until = NULL, status_reason = NULL WHERE id = $1", [user.id]);
      user.status = "active";
    }
    if (user.status === "banned" && user.suspended_until && new Date(user.suspended_until) <= new Date()) {
      await query("UPDATE users SET status = 'active', suspended_until = NULL, status_reason = NULL WHERE id = $1", [user.id]);
      user.status = "active";
    }
    if (user.status === "banned") {
      throw new ApiError(403, "Esta conta foi banida da plataforma.");
    }
    if (user.status === "suspended") {
      throw new ApiError(403, "Esta conta está temporariamente suspensa.");
    }

    await recordLoginAttempt(data.identifier.toLowerCase(), ip, true);
    await query("UPDATE users SET last_seen_at = now() WHERE id = $1", [user.id]);
    await createSession(user.id, Boolean(data.remember));

    return NextResponse.json({ ok: true, username: user.username, role: user.global_role });
  } catch (error) {
    return jsonError(error);
  }
}
