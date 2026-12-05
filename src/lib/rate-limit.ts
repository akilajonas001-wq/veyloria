import { one } from "@/lib/db";
import { ApiError } from "@/lib/api";

export async function checkLoginRate(identifier: string, ip: string) {
  const row = await one<{ count: string }>(
    `SELECT count(*)::text AS count FROM login_attempts
      WHERE success = false
        AND created_at > now() - interval '15 minutes'
        AND (identifier = $1 OR ip = $2)`,
    [identifier, ip]
  );
  if (Number(row?.count ?? 0) >= 8) {
    throw new ApiError(429, "Muitas tentativas de login. Aguarde 15 minutos e tente novamente.");
  }
}

export async function recordLoginAttempt(identifier: string, ip: string, success: boolean) {
  await one(
    "INSERT INTO login_attempts (identifier, ip, success) VALUES ($1,$2,$3) RETURNING id",
    [identifier.slice(0, 180), ip, success]
  );
  if (Math.random() < 0.05) {
    await one("DELETE FROM login_attempts WHERE created_at < now() - interval '2 days' RETURNING id");
  }
}

const buckets = new Map<string, { count: number; reset: number }>();

export function checkActionRate(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > max) {
    throw new ApiError(429, "Você está agindo rápido demais. Aguarde um instante.");
  }
}
