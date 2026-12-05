import { NextResponse } from "next/server";
import { z } from "zod";
import { one, query } from "@/lib/db";
import { jsonError, parseBody } from "@/lib/api";
import { getClientInfo, randomToken, sha256 } from "@/lib/auth";
import { checkActionRate } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
});

export async function POST(request: Request) {
  try {
    const data = await parseBody(request, schema);
    const { ip } = await getClientInfo();
    checkActionRate(`forgot:${ip}`, 5, 15 * 60_000);

    const user = await one<{ id: string }>("SELECT id FROM users WHERE email = $1 AND status = 'active'", [data.email]);
    let devResetUrl: string | null = null;

    if (user) {
      const token = randomToken(32);
      await query(
        `INSERT INTO password_resets (user_id, token_hash, expires_at)
         VALUES ($1,$2, now() + interval '1 hour')`,
        [user.id, sha256(token)]
      );
      // A integração de e-mail entra aqui (SMTP_HOST/SMTP_FROM). Em desenvolvimento,
      // o link é retornado para que o fluxo local permaneça totalmente funcional.
      if (process.env.NODE_ENV !== "production") {
        devResetUrl = `${process.env.APP_URL || "http://localhost:3000"}/reset-password?token=${token}`;
      }
    }

    return NextResponse.json({
      ok: true,
      message: "Se o e-mail existir, enviaremos as instruções de recuperação.",
      ...(devResetUrl ? { devResetUrl } : {}),
    });
  } catch (error) {
    return jsonError(error);
  }
}
