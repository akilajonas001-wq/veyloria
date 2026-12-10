import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { one, query } from "@/lib/db";
import type { AuthUser } from "@/types";

export const SESSION_COOKIE = "veyloria_session";
const SESSION_DAYS = 30;
const SHORT_SESSION_HOURS = 24;

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export async function getClientInfo() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  return { ip, userAgent: h.get("user-agent")?.slice(0, 500) ?? null };
}

export async function createSession(userId: string, persistent: boolean) {
  const token = randomToken();
  const { ip, userAgent } = await getClientInfo();
  const expiresAt = new Date(
    Date.now() + (persistent ? SESSION_DAYS * 24 : SHORT_SESSION_HOURS) * 60 * 60 * 1000
  );

  await query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, ip, persistent, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [userId, sha256(token), userAgent, ip, persistent, expiresAt]
  );

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(persistent ? { maxAge: SESSION_DAYS * 24 * 60 * 60 } : {}),
  });
  return token;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await query("UPDATE sessions SET revoked_at = now() WHERE token_hash = $1", [sha256(token)]);
  }
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const user = await one<AuthUser>(
    `SELECT u.id, u.username, u.email, u.global_role, u.status, u.created_at, u.last_seen_at,
            p.rpg_name, p.status_text, p.bio, p.avatar_url, p.avatar_framing, p.cover_url,
            p.cover_position, p.equipped_frame_id,
            f.css_class AS frame_css_class, f.image_url AS frame_image_url, f.name AS frame_name,
            f.art_display AS frame_display,
            f.effect_style AS frame_effect_style, f.effect_color AS frame_effect_color,
            f.effect_intensity AS frame_effect_intensity,
            f.effect2_style AS frame_effect2_style, f.effect2_color AS frame_effect2_color,
            f.effect2_intensity AS frame_effect2_intensity,
            us.presence_status, us.online_privacy, us.theme, us.reduced_motion, us.interface_scale
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN profiles p ON p.user_id = u.id
       JOIN user_settings us ON us.user_id = u.id
       LEFT JOIN frames f ON f.id = p.equipped_frame_id
      WHERE s.token_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND u.status = 'active'
      LIMIT 1`,
    [sha256(token)]
  );
  if (!user) return null;

  const lastSeen = new Date(user.last_seen_at).getTime();
  if (Date.now() - lastSeen > 45_000) {
    query("UPDATE users SET last_seen_at = now() WHERE id = $1", [user.id]).catch(() => {});
    query("UPDATE sessions SET last_used_at = now() WHERE token_hash = $1", [sha256(token)]).catch(() => {});
  }
  return user;
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function currentSessionTokenHash() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  return token ? sha256(token) : null;
}
