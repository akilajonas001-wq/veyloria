import { NextResponse } from "next/server";
import { isStaff, jsonError, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";
import { getMembership } from "@/lib/permissions";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const membership = await getMembership(id, user.id);
    if (!membership && !isStaff(user.global_role)) {
      return NextResponse.json({ error: "Você não participa desta sala." }, { status: 403 });
    }

    const sheets = await query<{
      id: string;
      user_id: string;
      room_id: string | null;
      name: string;
      is_default: boolean;
      data: Record<string, string>;
      content: string;
      image_url: string | null;
      background_url: string | null;
      updated_at: string;
      username: string;
      avatar_url: string | null;
      rpg_name: string | null;
    }>(
      `SELECT s.id, s.user_id, s.room_id, s.name, s.is_default, s.data, s.content,
              s.image_url, s.background_url, s.updated_at,
              u.username, p.avatar_url, p.rpg_name
         FROM rpg_sheets s
         JOIN users u ON u.id = s.user_id
         JOIN profiles p ON p.user_id = u.id
        WHERE s.deleted_at IS NULL
          AND (
            s.room_id = $1
            OR (s.room_id IS NULL AND EXISTS (
              SELECT 1 FROM room_members rm WHERE rm.room_id = $1 AND rm.user_id = s.user_id
            ))
          )
        ORDER BY s.is_default DESC, s.updated_at DESC
        LIMIT 120`,
      [id]
    );

    return NextResponse.json({
      sheets: sheets.map((sheet) => ({
        ...sheet,
        updated_at: new Date(sheet.updated_at).toISOString(),
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
