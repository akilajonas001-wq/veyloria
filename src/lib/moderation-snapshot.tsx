import React from "react";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SEVERITY_LABEL, type ModerationSeverity } from "@/lib/content-moderation";

export type SnapshotMember = {
  id: string;
  username: string;
  role: string;
  globalRole: string;
};

export type ModerationSnapshotData = {
  targetType: "room" | "subroom" | "conversation";
  targetId: string;
  name: string;
  description: string;
  coverUrl: string | null;
  ownerId: string | null;
  ownerUsername: string | null;
  memberCount: number;
  members: SnapshotMember[];
  isPrivate: boolean;
  joinPolicy: string | null;
  parentRoomId: string | null;
  parentRoomName: string | null;
  createdAt: string;
  categories: string[];
  labels: string[];
  terms: string[];
  severity: ModerationSeverity;
  reason: string;
};

const SNAPSHOT_DIR = path.join(process.cwd(), "storage", "moderation");
const SNAPSHOT_WIDTH = 1200;
const SNAPSHOT_HEIGHT = 675;

const TARGET_LABEL: Record<ModerationSnapshotData["targetType"], string> = {
  room: "Sala",
  subroom: "Sub-sala",
  conversation: "Grupo privado",
};

const ACCENT: Record<ModerationSeverity, string> = {
  low: "#7dd3fc",
  medium: "#fbbf24",
  high: "#fb7185",
  critical: "#f43f5e",
};

function truncate(value: string, max: number) {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

async function loadImageDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    if (url.startsWith("/uploads/")) {
      const relative = url.replace(/^\/uploads\//, "");
      const full = path.resolve(process.cwd(), "public", "uploads", relative);
      const root = path.resolve(process.cwd(), "public", "uploads");
      if (!full.startsWith(`${root}${path.sep}`)) return null;
      const buffer = await fs.readFile(full);
      if (buffer.byteLength > 5 * 1024 * 1024) return null;
      const extension = path.extname(full).slice(1).toLowerCase();
      const mime =
        extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : extension === "gif" ? "image/gif" : "image/jpeg";
      return `data:${mime};base64,${buffer.toString("base64")}`;
    }
    // Imagens externas são ignoradas de propósito: a captura é gerada no
    // servidor e não deve buscar URLs arbitrárias fornecidas por usuários.
  } catch {
    return null;
  }
  return null;
}

function SnapshotCard({ data, cover }: { data: ModerationSnapshotData; cover: string | null }) {
  const accent = ACCENT[data.severity] ?? ACCENT.high;
  const members = data.members.slice(0, 6);
  const extraMembers = Math.max(0, data.memberCount - members.length);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        background: "#070b16",
        color: "#e9ecf5",
        padding: "34px 38px 28px",
        position: "relative",
        fontFamily: "sans-serif",
      }}
    >
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cover}
          alt=""
          width={SNAPSHOT_WIDTH}
          height={SNAPSHOT_HEIGHT}
          style={{ position: "absolute", top: 0, left: 0, objectFit: "cover", opacity: 0.32 }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          background: "linear-gradient(115deg, rgba(7,11,22,0.97) 0%, rgba(7,11,22,0.84) 52%, rgba(7,11,22,0.55) 100%)",
        }}
      />
      <div style={{ display: "flex", alignItems: "center", gap: 12, position: "relative" }}>
        <div
          style={{
            display: "flex",
            borderRadius: 999,
            padding: "8px 16px",
            background: "rgba(244,63,94,0.16)",
            border: "1px solid rgba(244,63,94,0.45)",
            color: "#fecdd3",
            fontSize: 17,
            fontWeight: 700,
            letterSpacing: 1.6,
          }}
        >
          ALERTA AUTOMÁTICO
        </div>
        <div
          style={{
            display: "flex",
            borderRadius: 999,
            padding: "8px 16px",
            background: "rgba(255,255,255,0.05)",
            border: `1px solid ${accent}`,
            color: accent,
            fontSize: 17,
            fontWeight: 700,
          }}
        >
          Severidade {SEVERITY_LABEL[data.severity] ?? data.severity}
        </div>
        <div style={{ display: "flex", marginLeft: "auto", fontSize: 18, color: "#97a0b5" }}>
          {TARGET_LABEL[data.targetType]}
        </div>
      </div>

      <div style={{ display: "flex", gap: 30, flex: 1, marginTop: 26, position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, letterSpacing: 2, color: "#8f99af", textTransform: "uppercase" }}>
            Conteúdo sinalizado
          </div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 52, fontWeight: 700, lineHeight: 1.06, color: "#ffffff" }}>
            {truncate(data.name, 72)}
          </div>
          <div style={{ display: "flex", marginTop: 16, fontSize: 21, lineHeight: 1.4, color: "#c7cddd", maxHeight: 120 }}>
            {truncate(data.description || "Sem descrição informada.", 290)}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
            {data.labels.slice(0, 4).map((label) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  borderRadius: 8,
                  padding: "6px 12px",
                  background: "rgba(244,63,94,0.12)",
                  border: "1px solid rgba(244,63,94,0.34)",
                  color: "#fecdd3",
                  fontSize: 16,
                }}
              >
                {label}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", marginTop: 14, fontSize: 15, color: "#79839a" }}>
            Termos detectados: {data.terms.slice(0, 8).join(" · ")}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 320,
            flexShrink: 0,
            borderRadius: 18,
            padding: 20,
            background: "rgba(12,18,34,0.82)",
            border: "1px solid rgba(255,255,255,0.09)",
          }}
        >
          <div style={{ display: "flex", fontSize: 15, letterSpacing: 1.4, color: "#8f99af", textTransform: "uppercase" }}>
            Contexto
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontSize: 17 }}>
            <span style={{ color: "#8f99af" }}>Proprietário</span>
            <span style={{ color: "#f1f4fc", fontWeight: 600 }}>#{data.ownerUsername || "desconhecido"}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 17 }}>
            <span style={{ color: "#8f99af" }}>Membros</span>
            <span style={{ color: "#f1f4fc", fontWeight: 600 }}>{data.memberCount}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 17 }}>
            <span style={{ color: "#8f99af" }}>Visibilidade</span>
            <span style={{ color: "#f1f4fc", fontWeight: 600 }}>{data.isPrivate ? "Privada" : "Pública"}</span>
          </div>
          {data.parentRoomName ? (
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 17 }}>
              <span style={{ color: "#8f99af" }}>Sala mãe</span>
              <span style={{ color: "#f1f4fc", fontWeight: 600 }}>{truncate(data.parentRoomName, 22)}</span>
            </div>
          ) : null}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 17 }}>
            <span style={{ color: "#8f99af" }}>Criada em</span>
            <span style={{ color: "#f1f4fc", fontWeight: 600 }}>{formatDate(data.createdAt)}</span>
          </div>

          <div style={{ display: "flex", marginTop: 20, fontSize: 14, letterSpacing: 1.2, color: "#8f99af", textTransform: "uppercase" }}>
            Membros
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            {members.map((member) => (
              <div
                key={member.id}
                style={{
                  display: "flex",
                  borderRadius: 999,
                  padding: "5px 10px",
                  background: "rgba(255,255,255,0.06)",
                  fontSize: 14,
                  color: "#d6dbea",
                }}
              >
                #{member.username}
              </div>
            ))}
            {extraMembers > 0 ? (
              <div style={{ display: "flex", borderRadius: 999, padding: "5px 10px", background: "rgba(255,255,255,0.04)", fontSize: 14, color: "#8f99af" }}>
                +{extraMembers}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 18, fontSize: 14, color: "#6d768c", position: "relative" }}>
        <span>Captura automática de triagem · conteúdo não verificado por humanos</span>
        <span>{data.reason}</span>
      </div>
    </div>
  );
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(value: string, maxChars: number, maxLines: number) {
  const words = value.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    } else {
      current = next;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function SvgSnapshot({ data }: { data: ModerationSnapshotData }) {
  const accent = ACCENT[data.severity] ?? ACCENT.high;
  const description = wrapLines(data.description || "Sem descrição informada.", 74, 6);
  const lines = description
    .map((line, index) => `<text x="64" y="${300 + index * 34}" fill="#c7cddd" font-size="24" font-family="sans-serif">${escapeXml(line)}</text>`)
    .join("");
  const memberNames = data.members.slice(0, 10).map((member) => `#${member.username}`).join(" · ");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${SNAPSHOT_WIDTH}" height="${SNAPSHOT_HEIGHT}" viewBox="0 0 ${SNAPSHOT_WIDTH} ${SNAPSHOT_HEIGHT}">
  <rect width="100%" height="100%" fill="#070b16"/>
  <rect x="0" y="0" width="100%" height="8" fill="${accent}"/>
  <text x="64" y="76" fill="#fecdd3" font-size="22" font-weight="700" font-family="sans-serif">ALERTA AUTOMÁTICO · ${escapeXml(TARGET_LABEL[data.targetType].toUpperCase())}</text>
  <text x="64" y="130" fill="#ffffff" font-size="54" font-weight="700" font-family="sans-serif">${escapeXml(truncate(data.name, 62))}</text>
  <text x="64" y="176" fill="${accent}" font-size="24" font-family="sans-serif">Severidade ${escapeXml(SEVERITY_LABEL[data.severity] ?? data.severity)} · ${escapeXml(data.labels.join(" · "))}</text>
  ${lines}
  <text x="64" y="560" fill="#8f99af" font-size="20" font-family="sans-serif">Proprietário: #${escapeXml(data.ownerUsername || "desconhecido")} · ${data.memberCount} membros · ${data.isPrivate ? "Privada" : "Pública"}</text>
  <text x="64" y="592" fill="#8f99af" font-size="18" font-family="sans-serif">${escapeXml(truncate(memberNames, 90))}</text>
  <text x="64" y="640" fill="#6d768c" font-size="16" font-family="sans-serif">Captura automática de triagem · conteúdo não verificado por humanos</text>
</svg>`;
}

export async function renderModerationSnapshot(
  data: Omit<ModerationSnapshotData, "reason"> & { reason: string }
): Promise<{ url: string; file: string; data: ModerationSnapshotData }> {
  await fs.mkdir(SNAPSHOT_DIR, { recursive: true });
  const id = randomUUID();
  const cover = await loadImageDataUrl(data.coverUrl);

  try {
    const image = new ImageResponse(<SnapshotCard data={data} cover={cover} />, {
      width: SNAPSHOT_WIDTH,
      height: SNAPSHOT_HEIGHT,
    });
    const buffer = Buffer.from(await image.arrayBuffer());
    const filename = `${data.targetType}-${id}.png`;
    const full = path.join(SNAPSHOT_DIR, filename);
    await fs.writeFile(full, buffer, { flag: "wx" });
    return { url: `/api/admin/moderation/snapshots/${filename}`, file: full, data };
  } catch (error) {
    console.error("Falha ao gerar captura PNG; usando SVG.", error);
    const filename = `${data.targetType}-${id}.svg`;
    const full = path.join(SNAPSHOT_DIR, filename);
    await fs.writeFile(full, SvgSnapshot({ data }), { flag: "wx" });
    return { url: `/api/admin/moderation/snapshots/${filename}`, file: full, data };
  }
}

export async function deleteModerationSnapshot(file: string | null | undefined) {
  if (!file) return;
  const root = path.resolve(SNAPSHOT_DIR);
  const full = path.resolve(file);
  if (!full.startsWith(`${root}${path.sep}`)) return;
  await fs.unlink(full).catch(() => {});
}

export function snapshotFilenameFromUrl(url: string | null | undefined) {
  if (!url) return null;
  const match = url.match(/\/api\/admin\/moderation\/snapshots\/([a-zA-Z0-9-]+\.(?:png|svg))$/);
  return match?.[1] ?? null;
}
