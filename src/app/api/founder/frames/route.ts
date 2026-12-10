import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, cleanText, jsonError, parseBody, requireApiUser } from "@/lib/api";
import { one } from "@/lib/db";
import { deleteImage } from "@/lib/storage";
import { FRAME_CATEGORIES } from "@/lib/titles";
import { FRAME_EFFECT_STYLES, frameEffectCssClass } from "@/lib/frames";
import {
  FRAME_STRETCH_MAX,
  FRAME_STRETCH_MIN,
  bakeFrameArt,
  fitFrameArt,
} from "@/lib/frame-art";

const accessSchema = z.enum(["free", "time", "staff", "founder", "grant"]);

const transformSchema = {
  scale: z.number().min(0.25).max(6),
  offsetX: z.number().min(-200).max(200),
  offsetY: z.number().min(-200).max(200),
  stretchX: z.number().min(FRAME_STRETCH_MIN).max(FRAME_STRETCH_MAX).optional().default(1),
  stretchY: z.number().min(FRAME_STRETCH_MIN).max(FRAME_STRETCH_MAX).optional().default(1),
};

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("fit"),
    sourceUrl: z.string().trim().min(1).max(500),
  }),
  z.object({
    action: z.literal("save"),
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
    sourceUrl: z.string().trim().min(1).max(500),
    effectStyle: z.enum(FRAME_EFFECT_STYLES),
    effectColor: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor hexadecimal como #a78bfa."),
    effectIntensity: z.number().min(0).max(2),
    effect2Style: z.enum(FRAME_EFFECT_STYLES).optional().default("none"),
    effect2Color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor hexadecimal como #a78bfa.")
      .optional()
      .default("#7dd3fc"),
    effect2Intensity: z.number().min(0).max(2).optional().default(1),
    ...transformSchema,
  }),
]);

type FrameRow = {
  id: string;
  slug: string;
  image_url: string | null;
  art_source_url: string | null;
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

export async function POST(request: Request) {
  try {
    const user = await requireFounder();
    const data = await parseBody(request, schema);

    if (data.action === "fit") {
      const fit = await fitFrameArt(data.sourceUrl);
      return NextResponse.json({ fit });
    }

    const transform = {
      scale: data.scale,
      offsetX: data.offsetX,
      offsetY: data.offsetY,
      stretchX: data.stretchX,
      stretchY: data.stretchY,
    };

    if (data.id) {
      const current = await one<FrameRow>(
        "SELECT id, slug, image_url, art_source_url, created_by, is_builtin FROM frames WHERE id = $1 AND kind = 'profile'",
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

      const unlockDays = data.access === "time" ? data.unlockDays ?? 30 : null;
      const description = cleanText(data.description || "", 300);

      const updated = await one<{ id: string }>(
        `UPDATE frames
            SET name = $1, category = $2, description = $3, access = $4, unlock_days = $5,
                image_url = $6, art_source_url = $7, art_scale = $8, art_offset_x = $9, art_offset_y = $10,
                art_stretch_x = $11, art_stretch_y = $12, art_display = $13,
                effect_style = $14, effect_color = $15, effect_intensity = $16,
                effect2_style = $17, effect2_color = $18, effect2_intensity = $19,
                css_class = $20
          WHERE id = $21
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
      if (current.art_source_url && current.art_source_url !== data.sourceUrl) {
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

    const unlockDays = data.access === "time" ? data.unlockDays ?? 30 : null;

    const created = await one<{ id: string }>(
      `INSERT INTO frames
         (slug, name, category, description, css_class, image_url, art_source_url,
          art_scale, art_offset_x, art_offset_y, art_stretch_x, art_stretch_y, art_display,
          effect_style, effect_color, effect_intensity,
          effect2_style, effect2_color, effect2_intensity,
          is_builtin, is_active, access, unlock_days, kind, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,false,true,$20,$21,'profile',$22)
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
