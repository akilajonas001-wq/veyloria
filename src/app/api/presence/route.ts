import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";

const schema = z.object({
  status: z.enum(["online", "away", "invisible"]).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);
    await query("UPDATE users SET last_seen_at = now() WHERE id = $1", [user.id]);
    if (data.status) {
      await query("UPDATE user_settings SET presence_status = $1 WHERE user_id = $2", [data.status, user.id]);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
