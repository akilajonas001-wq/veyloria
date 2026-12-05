import { query } from "@/lib/db";
import { sanitizeTitleStyle } from "@/lib/titles";
import type { StyledTitle } from "@/types";

export async function getEquippedTitlesForUsers(userIds: string[]): Promise<Map<string, StyledTitle[]>> {
  const map = new Map<string, StyledTitle[]>();
  if (!userIds.length) return map;
  const rows = await query<{ user_id: string; user_title_id: string; id: string; text: string; style: unknown; is_official: boolean }>(
    `SELECT ut.user_id, ut.id AS user_title_id, t.id, t.text, t.style, t.is_official
       FROM user_titles ut
       JOIN titles t ON t.id = ut.title_id
      WHERE ut.user_id = ANY($1::uuid[])
        AND ut.equipped = true AND ut.hidden = false AND ut.revoked_at IS NULL
        AND t.deleted_at IS NULL
      ORDER BY ut.granted_at ASC`,
    [Array.from(new Set(userIds))]
  );
  for (const row of rows) {
    const list = map.get(row.user_id) ?? [];
    list.push({
      id: row.id,
      user_title_id: row.user_title_id,
      text: row.text,
      style: sanitizeTitleStyle(row.style),
      equipped: true,
      is_official: row.is_official,
    });
    map.set(row.user_id, list);
  }
  return map;
}
