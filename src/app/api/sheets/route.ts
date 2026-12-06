import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query, transaction } from "@/lib/db";
import { getMembership } from "@/lib/permissions";

const sheetData = z.record(z.string(), z.string().max(3000)).refine((value) => Object.keys(value).length <= 30, "A ficha possui campos demais.");
const sheetContent = z.string().max(20000);
const sheetUpload = z.string().max(500).nullable().optional().refine(
  (value) => value == null || value.startsWith("/uploads/"),
  "A imagem precisa ser enviada pelo site."
);

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: z.string().trim().min(1).max(60),
    roomId: z.string().uuid().nullable().optional(),
    data: sheetData.optional().default({}),
    content: sheetContent.optional().default(""),
    imageUrl: sheetUpload,
    backgroundUrl: sheetUpload,
    isDefault: z.boolean().optional().default(false),
  }),
  z.object({
    action: z.literal("update"),
    sheetId: z.string().uuid(),
    name: z.string().trim().min(1).max(60).optional(),
    roomId: z.string().uuid().nullable().optional(),
    data: sheetData.optional(),
    content: sheetContent.optional(),
    imageUrl: sheetUpload,
    backgroundUrl: sheetUpload,
    isDefault: z.boolean().optional(),
  }),
  z.object({ action: z.literal("delete"), sheetId: z.string().uuid() }),
  z.object({ action: z.literal("duplicate"), sheetId: z.string().uuid() }),
  z.object({ action: z.literal("default"), sheetId: z.string().uuid() }),
]);

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const data = await parseBody(request, schema);

    if (data.action === "create") {
      if (data.roomId) {
        const membership = await getMembership(data.roomId, user.id);
        if (!membership) return NextResponse.json({ error: "Você precisa participar da sala para usar esta ficha." }, { status: 403 });
      }
      const count = await one<{ count: string }>("SELECT count(*)::text AS count FROM rpg_sheets WHERE user_id = $1 AND deleted_at IS NULL", [user.id]);
      const makeDefault = data.isDefault || Number(count?.count ?? 0) === 0;
      const sheet = await transaction(async (client) => {
        if (makeDefault) await client.query("UPDATE rpg_sheets SET is_default = false WHERE user_id = $1", [user.id]);
        return client.query<{ id: string }>(
          `INSERT INTO rpg_sheets (user_id,room_id,name,data,content,image_url,background_url,is_default)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [
            user.id,
            data.roomId || null,
            cleanText(data.name, 60),
            JSON.stringify(data.data),
            cleanText(data.content, 20000),
            data.imageUrl || null,
            data.backgroundUrl || null,
            makeDefault,
          ]
        );
      });
      return NextResponse.json({ ok: true, sheetId: sheet.rows[0].id }, { status: 201 });
    }

    const sheet = await one<{ id: string; user_id: string; room_id: string | null; is_default: boolean }>(
      "SELECT id,user_id,room_id,is_default FROM rpg_sheets WHERE id = $1 AND deleted_at IS NULL",
      [data.sheetId]
    );
    if (!sheet) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });
    if (sheet.user_id !== user.id) return NextResponse.json({ error: "Esta ficha não é sua." }, { status: 403 });

    if (data.action === "delete") {
      await query("UPDATE rpg_sheets SET deleted_at = now(), is_default = false WHERE id = $1", [data.sheetId]);
      if (sheet.is_default) {
        await query(
          `UPDATE rpg_sheets SET is_default = true WHERE id = (
            SELECT id FROM rpg_sheets WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1
          )`,
          [user.id]
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (data.action === "duplicate") {
      const copy = await one<{ id: string }>(
        `INSERT INTO rpg_sheets (user_id,room_id,name,data,content,image_url,background_url,is_default)
         SELECT user_id, room_id, name || ' (cópia)', data, content, image_url, background_url, false
           FROM rpg_sheets WHERE id = $1 RETURNING id`,
        [data.sheetId]
      );
      return NextResponse.json({ ok: true, sheetId: copy?.id });
    }

    if (data.action === "default") {
      await transaction(async (client) => {
        await client.query("UPDATE rpg_sheets SET is_default = false WHERE user_id = $1", [user.id]);
        await client.query("UPDATE rpg_sheets SET is_default = true WHERE id = $1", [data.sheetId]);
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "update") {
      if (data.roomId) {
        const membership = await getMembership(data.roomId, user.id);
        if (!membership) return NextResponse.json({ error: "Você precisa participar da sala para usar esta ficha." }, { status: 403 });
      }
      const fields: string[] = [];
      const values: unknown[] = [];
      let index = 1;
      const add = (column: string, value: unknown) => { fields.push(`${column} = $${index}`); values.push(value); index += 1; };
      if (data.name !== undefined) add("name", cleanText(data.name, 60));
      if (data.roomId !== undefined) add("room_id", data.roomId);
      if (data.data !== undefined) add("data", JSON.stringify(data.data));
      if (data.content !== undefined) add("content", cleanText(data.content, 20000));
      if (data.imageUrl !== undefined) add("image_url", data.imageUrl);
      if (data.backgroundUrl !== undefined) add("background_url", data.backgroundUrl);
      if (data.isDefault !== undefined) add("is_default", data.isDefault);
      if (!fields.length) return NextResponse.json({ ok: true });
      values.push(data.sheetId);
      await transaction(async (client) => {
        if (data.isDefault) await client.query("UPDATE rpg_sheets SET is_default = false WHERE user_id = $1", [user.id]);
        await client.query(`UPDATE rpg_sheets SET ${fields.join(", ")}, updated_at = now() WHERE id = $${index}`, values);
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
