import { NextResponse } from "next/server";
import { assertSameOrigin, jsonError, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";
import { requireConversationMember } from "@/lib/conversations";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    const { id } = await params;
    await requireConversationMember(id, user.id);
    await query(
      "UPDATE conversation_members SET last_read_at = now(), hidden_at = NULL WHERE conversation_id = $1 AND user_id = $2",
      [id, user.id]
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
