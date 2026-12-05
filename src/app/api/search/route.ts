import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { jsonError, requireApiUser } from "@/lib/api";
import { presenceExpr } from "@/lib/permissions";
import type { StyledTitle } from "@/types";
import { sanitizeTitleStyle } from "@/lib/titles";

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const rawQuery = (searchParams.get("q") || "").trim().slice(0, 80);
    const q = rawQuery.replace(/^[#@]+/, "").trim();
    if (!q) return NextResponse.json({ results: [] });

    const rows = await query<{
      id: string;
      username: string;
      rpg_name: string | null;
      avatar_url: string | null;
      avatar_framing: { x: number; y: number; zoom: number };
      frame_css_class: string | null;
      frame_image_url: string | null;
      presence: string;
      created_at: string;
      is_friend: boolean;
      request_sent: boolean;
      request_received: boolean;
    }>(
      `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              ${presenceExpr("u", "us")} AS presence, u.created_at,
              EXISTS (
                SELECT 1 FROM friendships fr WHERE fr.status = 'accepted'
                AND ((fr.requester_id = $1 AND fr.addressee_id = u.id) OR (fr.requester_id = u.id AND fr.addressee_id = $1))
              ) AS is_friend,
              EXISTS (
                SELECT 1 FROM friendships fr WHERE fr.status = 'pending' AND fr.requester_id = $1 AND fr.addressee_id = u.id
              ) AS request_sent,
              EXISTS (
                SELECT 1 FROM friendships fr WHERE fr.status = 'pending' AND fr.requester_id = u.id AND fr.addressee_id = $1
              ) AS request_received
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         JOIN user_settings us ON us.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE u.status = 'active'
          AND (
            u.username ILIKE '%' || $2 || '%'
            OR p.rpg_name ILIKE '%' || $2 || '%'
            OR u.id::text ILIKE $2 || '%'
          )
          AND NOT EXISTS (
            SELECT 1 FROM user_blocks b
             WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
          )
        ORDER BY
          CASE
            WHEN lower(u.username::text) = lower($2) THEN 0
            WHEN u.username ILIKE $2 || '%' THEN 1
            WHEN p.rpg_name ILIKE $2 || '%' THEN 2
            ELSE 3
          END,
          u.last_seen_at DESC NULLS LAST,
          u.username ASC
        LIMIT 12`,
      [user.id, q]
    );

    const ids = rows.map((r) => r.id);
    const titleRows = ids.length
      ? await query<{ user_id: string; user_title_id: string; id: string; text: string; style: unknown }>(
          `SELECT ut.user_id, ut.id AS user_title_id, t.id, t.text, t.style
             FROM user_titles ut
             JOIN titles t ON t.id = ut.title_id
            WHERE ut.user_id = ANY($1::uuid[])
              AND ut.equipped = true AND ut.hidden = false AND ut.revoked_at IS NULL
              AND t.deleted_at IS NULL
            ORDER BY ut.granted_at ASC`,
          [ids]
        )
      : [];
    const titlesByUser = new Map<string, StyledTitle[]>();
    for (const row of titleRows) {
      const list = titlesByUser.get(row.user_id) ?? [];
      list.push({
        id: row.id,
        user_title_id: row.user_title_id,
        text: row.text,
        style: sanitizeTitleStyle(row.style),
        equipped: true,
      });
      titlesByUser.set(row.user_id, list);
    }

    const results = rows.map((row) => ({ ...row, titles: titlesByUser.get(row.id) ?? [] }));
    return NextResponse.json({ results });
  } catch (error) {
    return jsonError(error);
  }
}
