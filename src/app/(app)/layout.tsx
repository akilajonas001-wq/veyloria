import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { frameGlowFilter, parseFrameEffectStyle } from "@/lib/frames";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [counts, effects] = await Promise.all([
    one<{ notifications: string; messages: string; friend_requests: string }>(
      `SELECT
        (SELECT count(*) FROM notifications n
          WHERE n.user_id = $1 AND n.read_at IS NULL AND n.deleted_at IS NULL)::text AS notifications,
        (SELECT count(*) FROM private_messages pm
          JOIN conversation_members cm ON cm.conversation_id = pm.conversation_id
          WHERE cm.user_id = $1 AND cm.left_at IS NULL AND cm.hidden_at IS NULL
            AND pm.sender_id <> $1 AND pm.deleted_at IS NULL
            AND pm.created_at > cm.last_read_at)::text AS messages,
        (SELECT count(*) FROM friendships f
          WHERE f.addressee_id = $1 AND f.status = 'pending')::text AS friend_requests`,
      [user.id]
    ),
    query<{
      slug: string;
      art_display: number | string | null;
      effect_style: string | null;
      effect_color: string | null;
      effect_intensity: number | string | null;
      effect2_style: string | null;
      effect2_color: string | null;
      effect2_intensity: number | string | null;
    }>(
      `SELECT slug, art_display,
              effect_style, effect_color, effect_intensity,
              effect2_style, effect2_color, effect2_intensity
         FROM frames
        WHERE image_url IS NOT NULL`
    ),
  ]);

  // As cores dos efeitos e a malha da arte vivem no banco e são aplicadas por
  // classes; assim qualquer avatar do site ganha o acabamento sem carregar
  // mais dados.
  const effectCss = effects
    .map((row) => {
      const slug = row.slug.replace(/[^a-z0-9-]/g, "");
      const displayRaw = Number(row.art_display);
      const display = Number.isFinite(displayRaw)
        ? Math.min(3.2, Math.max(2, displayRaw))
        : 2;
      const color = row.effect_color && /^#[0-9a-fA-F]{6}$/.test(row.effect_color) ? row.effect_color : "#a78bfa";
      const color2 = row.effect2_color && /^#[0-9a-fA-F]{6}$/.test(row.effect2_color) ? row.effect2_color : "#7dd3fc";
      const rawIntensity = Number(row.effect_intensity);
      const rawIntensity2 = Number(row.effect2_intensity);
      const intensity = Math.min(2, Math.max(0, Number.isFinite(rawIntensity) ? rawIntensity : 1));
      const intensity2 = Math.min(2, Math.max(0, Number.isFinite(rawIntensity2) ? rawIntensity2 : 1));
      const style = parseFrameEffectStyle(row.effect_style);
      const style2 = parseFrameEffectStyle(row.effect2_style);
      const hasEffect = style !== "none" || style2 !== "none";

      // Molduras comuns (200% e sem efeito) usam os padrões do CSS.
      if (!hasEffect && display === 2) return "";

      const glow = Math.round(Math.min(1, intensity / 2) * 100);
      const glow2 = Math.round(Math.min(1, intensity2 / 2) * 100);
      const filter =
        hasEffect
          ? frameGlowFilter([
              { style, color, intensity },
              { style: style2, color: color2, intensity: intensity2 },
            ])
          : "";
      const vars = [
        `--frame-display:${display}`,
        `--frame-art-size:${display * 100}%`,
      ];
      if (style !== "none") {
        vars.push(
          `--fx-color:${color}`,
          `--fx-strength:${intensity}`,
          `--fx-glow:${glow}%`
        );
      }
      if (style2 !== "none") {
        vars.push(
          `--fx2-color:${color2}`,
          `--fx2-strength:${intensity2}`,
          `--fx2-glow:${glow2}%`
        );
      }
      if (filter) vars.push(`--frame-glow-filter:${filter}`);
      return `.frame-fx-${slug}{${vars.join(";")}}`;
    })
    .filter(Boolean)
    .join("");

  return (
    <>
      {effectCss ? <style dangerouslySetInnerHTML={{ __html: effectCss }} /> : null}
      <AppShell
        user={user}
        counts={{
          notifications: Number(counts?.notifications ?? 0),
          messages: Number(counts?.messages ?? 0),
          friendRequests: Number(counts?.friend_requests ?? 0),
        }}
      >
        {children}
      </AppShell>
    </>
  );
}
