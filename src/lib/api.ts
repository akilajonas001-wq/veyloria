import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getCurrentUser } from "@/lib/auth";
import type { AuthUser } from "@/types";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("host");
  try {
    if (new URL(origin).host !== host) {
      throw new ApiError(403, "Origem da requisição não permitida.");
    }
  } catch {
    throw new ApiError(403, "Origem da requisição inválida.");
  }
}

export async function requireApiUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Sua sessão expirou. Entre novamente.");
  return user;
}

export function jsonError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof ZodError) {
    const message = error.issues[0]?.message || "Dados inválidos.";
    return NextResponse.json({ error: message, issues: error.issues }, { status: 422 });
  }
  const pgError = error as { code?: string; constraint?: string; detail?: string };
  if (pgError?.code === "23505" || pgError?.code === "23P01") {
    return NextResponse.json({ error: "Esta ação já foi registrada." }, { status: 409 });
  }
  if (pgError?.code === "23503") {
    return NextResponse.json({ error: "O item relacionado não existe mais." }, { status: 409 });
  }
  console.error("[api]", error);
  return NextResponse.json({ error: "Não foi possível concluir a ação. Tente novamente." }, { status: 500 });
}

export async function parseBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  assertSameOrigin(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "Corpo da requisição inválido.");
  }
  return schema.parse(body);
}

export function cleanText(value: string, max = 2000) {
  return value
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

export function isStaff(role: string) {
  return role === "platform_owner" || role === "admin" || role === "moderator";
}
