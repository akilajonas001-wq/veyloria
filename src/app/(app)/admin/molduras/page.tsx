import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { FrameStudio, type StudioFrame } from "@/components/admin/frame-studio";
import { parseFrameEffectStyle, type FrameAccess } from "@/lib/frames";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Estúdio de molduras" };

type FrameRow = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string | null;
  access: FrameAccess;
  unlock_days: number | null;
  image_url: string;
  art_source_url: string | null;
  art_scale: number | string;
  art_offset_x: number | string;
  art_offset_y: number | string;
  art_stretch_x: number | string;
  art_stretch_y: number | string;
  art_display: number | string;
  effect_style: string | null;
  effect_color: string | null;
  effect_intensity: number | string | null;
  effect2_style: string | null;
  effect2_color: string | null;
  effect2_intensity: number | string | null;
};

export default async function FrameStudioPage() {
  const viewer = await requireUser();
  if (viewer.global_role !== "platform_owner") redirect("/home");

  const [rows, profile] = await Promise.all([
    query<FrameRow>(
      `SELECT id, slug, name, category, description, access, unlock_days,
              image_url, art_source_url, art_scale, art_offset_x, art_offset_y,
              art_stretch_x, art_stretch_y, art_display,
              effect_style, effect_color, effect_intensity,
              effect2_style, effect2_color, effect2_intensity
         FROM frames
        WHERE kind = 'profile' AND image_url IS NOT NULL AND is_active = true
        ORDER BY name ASC`
    ),
    one<{ avatar_url: string | null; avatar_framing: { x: number; y: number; zoom: number } | null }>(
      "SELECT avatar_url, avatar_framing FROM profiles WHERE user_id = $1",
      [viewer.id]
    ),
  ]);

  const frames: StudioFrame[] = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    description: row.description,
    access: row.access,
    unlockDays: row.unlock_days,
    imageUrl: row.image_url,
    sourceUrl: row.art_source_url,
    scale: Number(row.art_scale) || 2,
    offsetX: Number(row.art_offset_x) || 0,
    offsetY: Number(row.art_offset_y) || 0,
    stretchX: Number(row.art_stretch_x) || 1,
    stretchY: Number(row.art_stretch_y) || 1,
    display: Number(row.art_display) || 2,
    effectStyle: parseFrameEffectStyle(row.effect_style),
    effectColor: row.effect_color ?? "#a78bfa",
    effectIntensity: Number(row.effect_intensity ?? 1),
    effect2Style: parseFrameEffectStyle(row.effect2_style),
    effect2Color: row.effect2_color ?? "#7dd3fc",
    effect2Intensity: Number(row.effect2_intensity ?? 1),
  }));

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-4 sm:px-6">
      <FrameStudio
        initialFrames={frames}
        founder={{
          username: viewer.username,
          avatarUrl: profile?.avatar_url ?? null,
          framing: profile?.avatar_framing ?? { x: 50, y: 50, zoom: 1 },
        }}
      />
    </div>
  );
}
