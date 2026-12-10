import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one, query } from "@/lib/db";
import { deleteImage } from "@/lib/storage";
import { FRAME_CATEGORIES } from "@/lib/titles";
import { FRAME_EFFECT_STYLES, frameEffectCssClass } from "@/lib/frames";
import {
  FRAME_MESH_VERSION,
  FRAME_PIN_DELTA_MAX,
  FRAME_PIN_RADIUS_MAX,
  FRAME_PIN_RADIUS_MIN,
  FRAME_STRETCH_MAX,
  FRAME_STRETCH_MIN,
  clampPin,
} from "@/lib/frame-mesh";
import { bakeFrameArt, fitFrameArt } from "@/lib/frame-art";

const accessSchema = z.enum(["free", "time", "staff", "founder", "grant"]);

const pinSchema = z.object({
  x: z.number().min(-3).max(3),
  y: z.number().min(-3).max(3),
  dx: z.number().min(-FRAME_PIN_DELTA_MAX).max(FRAME_PIN_DELTA_MAX),
  dy: z.number().min(-FRAME_PIN_DELTA_MAX).max(FRAME_PIN_DELTA_MAX),
  r: z.number().min(FRAME_PIN_RADIUS_MIN).max(FRAME_PIN_RADIUS_MAX),
});

const transformSchema = {
  scale: z.number().min(0.25).max(6).optional().default(2),
  offsetX: z.number().min(-200).max(200).optional().default(0),
  offsetY: z.number().min(-200).max(200).optional().default(0),
  stretchX: z.number().min(FRAME_STRETCH_MIN).max(FRAME_STRETCH_MAX).optional().default(1),
  stretchY: z.number().min(FRAME_STRETCH_MIN).max(FRAME_STRETCH_MAX).optional().default(1),
  pins: z.array(pinSchema).max(40).optional().default([]),
};

const coverTransformSchema = {
  coverScale: z.number().min(0.4).max(2).optional().default(1),
  coverOffsetX: z.number().min(-100).max(100).optional().default(0),
  coverOffsetY: z.number().min(-100).max(100).optional().default(0),
  coverStretchX: z.number().min(0.4).max(2).optional().default(1),
  coverStretchY: z.number().min(0.4).max(2).optional().default(1),
  coverColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor hexadecimal como #a78bfa.")
    .nullable()
    .optional(),
};

const effectSchema = {
  effectStyle: z.enum(FRAME_EFFECT_STYLES).optional().default("none"),
  effectColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor hexadecimal como #a78bfa.")
    .optional()
    .default("#a78bfa"),
  effectIntensity: z.number().min(0).max(2).optional().default(1),
  effect2Style: z.enum(FRAME_EFFECT_STYLES).optional().default("none"),
  effect2Color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor hexadecimal como #a78bfa.")
    .optional()
    .default("#7dd3fc"),
  effect2Intensity: z.number().min(0).max(2).optional().default(1),
};

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("fit"),
    sourceUrl: z.string().trim().min(1).max(500),
  }),
  z.object({
    action: z.literal("delete"),
    id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("save"),
    kind: z.enum(["profile", "cover"]).optional().default("profile"),
    id: z.string().uuid().optional(),
    slug: z
      .string()
      .trim()
      .min(3)
      .max(50)
      .regex(/^[a-z0-9-]+$/, "Use letras minúsculas, números e hífen.")
      .optional(),
    name: z.string().trim().min(2).max(60),
    category: z.enum(FRAME_CATEGORIES),
    description: z.string().max(300).optional().default(""),
    access: accessSchema,
    unlockDays: z.number().int().min(1).max(3650).nullable().optional(),
    sourceUrl: z.string().trim().min(1).max(500).optional(),
    /** Estilo-base das molduras de capa (ex.: cover-frame-aurora). */
    coverStyle: z
      .string()
      .trim()
      .regex(/^cover-frame(-[a-z0-9-]+)?$/, "Estilo de capa inválido.")
      .optional(),
    ...effectSchema,
    ...transformSchema,
    ...coverTransformSchema,
  }),
]);

type FrameRow = {
  id: string;
  slug: string;
  name: string;
  kind: "profile" | "cover";
  image_url: string | null;
  art_source_url: string | null;
  art_mesh: unknown;
  created_by: string | null;
  is_builtin: boolean;
};

async function requireFounder() {
  const user = await requireApiUser();
  if (user.global_role !== "platform_owner") {
    throw new ApiError(403, "Apenas o fundador pode gerenciar as molduras.");
  }
  return user;
}

function sanitizePins(pins: z.infer<typeof pinSchema>[] | undefined) {
  return (pins ?? []).slice(0, 40).map((pin) => {
    const safe = clampPin(pin);
    return {
      x: Number(safe.x.toFixed(4)),
      y: Number(safe.y.toFixed(4)),
      dx: Number(safe.dx.toFixed(4)),
      dy: Number(safe.dy.toFixed(4)),
      r: Number(safe.r.toFixed(4)),
    };
  });
}

/**
 * Remove os arquivos da moldura apagada, mas poupa qualquer arte que ainda
 * esteja sendo usada por outra moldura. A arte original pode ser compartilhada
 * como fonte (ex.: uma moldura de teste criada a partir de outra), e apagá-la
 * deixaria a moldura original sem prévia para editar.
 */
async function deleteOrphanedFrameFiles(...urls: (string | null)[]) {
  const candidates = new Set(urls.filter((url): url is string => Boolean(url)));
  if (candidates.size === 0) return;

  const values = Array.from(candidates);
  const remaining = await query<{ image_url: string | null; art_source_url: string | null }>(
    `SELECT image_url, art_source_url FROM frames
      WHERE image_url = ANY($1::text[]) OR art_source_url = ANY($1::text[])`,
    [values]
  );
  const used = new Set<string>();
  for (const row of remaining) {
    if (row.image_url) used.add(row.image_url);
    if (row.art_source_url) used.add(row.art_source_url);
  }
  for (const url of values) {
    if (!used.has(url)) await deleteImage(url);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireFounder();
    const data = await parseBody(request, schema);

    if (data.action === "fit") {
      const fit = await fitFrameArt(data.sourceUrl);
      return NextResponse.json({ fit });
    }

    if (data.action === "delete") {
      const current = await one<FrameRow>(
        "SELECT id, slug, name, kind, image_url, art_source_url, art_mesh, created_by, is_builtin FROM frames WHERE id = $1",
        [data.id]
      );
      if (!current) throw new ApiError(404, "Moldura não encontrada.");
      await one("DELETE FROM frames WHERE id = $1 RETURNING id", [data.id]);
      await deleteOrphanedFrameFiles(current.image_url, current.art_source_url);
      return NextResponse.json({ ok: true, id: data.id, name: current.name });
    }

    const isCover = data.kind === "cover";
    const unlockDays = data.access === "time" ? data.unlockDays ?? 30 : null;
    const description = cleanText(data.description || "", 300);

    if (isCover) {
      const coverStyle = data.coverStyle ?? "cover-frame";
      if (data.id) {
        const current = await one<FrameRow>(
          "SELECT id, slug, name, kind, image_url, art_source_url, art_mesh, created_by, is_builtin FROM frames WHERE id = $1 AND kind = 'cover'",
          [data.id]
        );
        if (!current) throw new ApiError(404, "Moldura de capa não encontrada.");

        await one(
          `UPDATE frames
              SET name = $1, category = $2, description = $3, access = $4, unlock_days = $5,
                  effect_style = $6, effect_color = $7, effect_intensity = $8,
                  effect2_style = $9, effect2_color = $10, effect2_intensity = $11,
                  cover_scale = $12, cover_offset_x = $13, cover_offset_y = $14,
                  cover_stretch_x = $15, cover_stretch_y = $16, cover_color = $17,
                  css_class = $18
            WHERE id = $19
            RETURNING id`,
          [
            cleanText(data.name, 60),
            data.category,
            description,
            data.access,
            unlockDays,
            data.effectStyle,
            data.effectColor,
            data.effectIntensity,
            data.effect2Style,
            data.effect2Color,
            data.effect2Intensity,
            data.coverScale,
            data.coverOffsetX,
            data.coverOffsetY,
            data.coverStretchX,
            data.coverStretchY,
            data.coverColor ?? null,
            coverStyle,
            data.id,
          ]
        );
        return NextResponse.json({ ok: true, id: data.id, kind: "cover" });
      }

      const slug = data.slug;
      if (!slug) throw new ApiError(400, "Informe um identificador para a moldura de capa.");
      const exists = await one<{ id: string }>("SELECT id FROM frames WHERE slug = $1", [slug]);
      if (exists) throw new ApiError(409, "Já existe uma moldura com esse identificador.");

      const created = await one<{ id: string }>(
        `INSERT INTO frames
           (slug, name, category, description, css_class,
            effect_style, effect_color, effect_intensity,
            effect2_style, effect2_color, effect2_intensity,
            cover_scale, cover_offset_x, cover_offset_y, cover_stretch_x, cover_stretch_y, cover_color,
            is_builtin, is_active, access, unlock_days, kind, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,false,true,$18,$19,'cover',$20)
         RETURNING id`,
        [
          slug,
          cleanText(data.name, 60),
          data.category,
          description,
          coverStyle,
          data.effectStyle,
          data.effectColor,
          data.effectIntensity,
          data.effect2Style,
          data.effect2Color,
          data.effect2Intensity,
          data.coverScale,
          data.coverOffsetX,
          data.coverOffsetY,
          data.coverStretchX,
          data.coverStretchY,
          data.coverColor ?? null,
          data.access,
          unlockDays,
          user.id,
        ]
      );

      return NextResponse.json({ ok: true, id: created?.id, kind: "cover" }, { status: 201 });
    }

    if (!data.sourceUrl) throw new ApiError(400, "Envie a arte da moldura antes de salvar.");
    const pins = sanitizePins(data.pins);
    const mesh = {
      v: FRAME_MESH_VERSION,
      stretchX: data.stretchX,
      stretchY: data.stretchY,
      pins,
    };
    const transform = {
      scale: data.scale,
      offsetX: data.offsetX,
      offsetY: data.offsetY,
      stretchX: data.stretchX,
      stretchY: data.stretchY,
      pins,
    };

    if (data.id) {
      const current = await one<FrameRow>(
        "SELECT id, slug, name, kind, image_url, art_source_url, art_mesh, created_by, is_builtin FROM frames WHERE id = $1 AND kind = 'profile'",
        [data.id]
      );
      if (!current) throw new ApiError(404, "Moldura não encontrada.");

      const sourceUrl = current.art_source_url || current.image_url;
      if (!sourceUrl) throw new ApiError(422, "Esta moldura ainda não tem uma arte enviada.");

      let baked: { url: string; display: number };
      try {
        baked = await bakeFrameArt(data.sourceUrl || sourceUrl, transform, current.slug);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(422, "Não foi possível processar a imagem. Envie um PNG válido.");
      }

      const updated = await one<{ id: string }>(
        `UPDATE frames
            SET name = $1, category = $2, description = $3, access = $4, unlock_days = $5,
                image_url = $6, art_source_url = $7, art_scale = $8, art_offset_x = $9, art_offset_y = $10,
                art_stretch_x = $11, art_stretch_y = $12, art_display = $13, art_mesh = $14,
                effect_style = $15, effect_color = $16, effect_intensity = $17,
                effect2_style = $18, effect2_color = $19, effect2_intensity = $20,
                css_class = $21
          WHERE id = $22
          RETURNING id`,
        [
          cleanText(data.name, 60),
          data.category,
          description,
          data.access,
          unlockDays,
          baked.url,
          data.sourceUrl || sourceUrl,
          transform.scale,
          transform.offsetX,
          transform.offsetY,
          transform.stretchX,
          transform.stretchY,
          baked.display,
          mesh,
          data.effectStyle,
          data.effectColor,
          data.effectIntensity,
          data.effect2Style,
          data.effect2Color,
          data.effect2Intensity,
          frameEffectCssClass(current.slug, data.effectStyle, data.effect2Style),
          data.id,
        ]
      );

      const previous = current.image_url;
      if (previous && previous !== baked.url && previous !== (data.sourceUrl || sourceUrl)) {
        await deleteImage(previous);
      }
      if (current.art_source_url && data.sourceUrl && current.art_source_url !== data.sourceUrl) {
        await deleteImage(current.art_source_url);
      }

      return NextResponse.json({ ok: true, id: updated?.id, imageUrl: baked.url, display: baked.display });
    }

    const slug = data.slug;
    if (!slug) throw new ApiError(400, "Informe um identificador para a moldura.");

    const exists = await one<{ id: string }>("SELECT id FROM frames WHERE slug = $1", [slug]);
    if (exists) throw new ApiError(409, "Já existe uma moldura com esse identificador.");

    let baked: { url: string; display: number };
    try {
      baked = await bakeFrameArt(data.sourceUrl, transform, slug);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(422, "Não foi possível processar a imagem. Envie um PNG válido.");
    }

    const created = await one<{ id: string }>(
      `INSERT INTO frames
         (slug, name, category, description, css_class, image_url, art_source_url,
          art_scale, art_offset_x, art_offset_y, art_stretch_x, art_stretch_y, art_display, art_mesh,
          effect_style, effect_color, effect_intensity,
          effect2_style, effect2_color, effect2_intensity,
          is_builtin, is_active, access, unlock_days, kind, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,false,true,$21,$22,'profile',$23)
       RETURNING id`,
      [
        slug,
        cleanText(data.name, 60),
        data.category,
        cleanText(data.description || "", 300),
        frameEffectCssClass(slug, data.effectStyle, data.effect2Style),
        baked.url,
        data.sourceUrl,
        transform.scale,
        transform.offsetX,
        transform.offsetY,
        transform.stretchX,
        transform.stretchY,
        baked.display,
        mesh,
        data.effectStyle,
        data.effectColor,
        data.effectIntensity,
        data.effect2Style,
        data.effect2Color,
        data.effect2Intensity,
        data.access,
        unlockDays,
        user.id,
      ]
    );

    return NextResponse.json({ ok: true, id: created?.id, imageUrl: baked.url, display: baked.display }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
