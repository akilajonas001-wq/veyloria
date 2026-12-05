import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";
import { requireRoomMember } from "@/lib/permissions";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    await requireRoomMember(id, user.id);

    const sheets = await query<{
      id: string;
      user_id: string;
      name: string;
      is_default: boolean;
      data: Record<string, string>;
      image_url: string | null;
      updated_at: string;
      username: string;
      avatar_url: string | null;
      rpg_name: string | null;
    }>(
      `SELECT s.id, s.user_id, s.name, s.is_default, s.data, s.image_url, s.updated_at,
              u.username, p.avatar_url, p.rpg_name
         FROM rpg_sheets s
         JOIN users u ON u.id = s.user_id
         JOIN profiles p ON p.user_id = u.id
        WHERE s.room_id = $1 AND s.deleted_at IS NULL
        ORDER BY s.updated_at DESC
        LIMIT 60`,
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
