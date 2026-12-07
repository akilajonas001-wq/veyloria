import { one, query, transaction } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { detectContent, type ModerationSeverity } from "@/lib/content-moderation";
import {
  deleteModerationSnapshot,
  renderModerationSnapshot,
  type ModerationSnapshotData,
  type SnapshotMember,
} from "@/lib/moderation-snapshot";

export type ModerationTargetType = "room" | "subroom" | "conversation";

type TargetContext = Omit<ModerationSnapshotData, "categories" | "labels" | "terms" | "severity" | "reason">;

type TargetMemberRow = {
  id: string;
  username: string;
  role: string;
  global_role: string;
};

async function roomContext(roomId: string, subroomId?: string): Promise<TargetContext | null> {
  if (subroomId) {
    const subroom = await one<{
      id: string;
      room_id: string;
      name: string;
      description: string;
      cover_url: string | null;
      created_at: string;
      created_by: string | null;
      creator_username: string | null;
      parent_name: string;
      parent_private: boolean;
      parent_join_policy: string;
      member_count: number;
    }>(
      `SELECT s.id, s.room_id, s.name, s.description, s.cover_url, s.created_at, s.created_by,
              u.username AS creator_username, r.name AS parent_name, r.is_private AS parent_private,
              r.join_policy AS parent_join_policy,
              (SELECT count(*) FROM room_members rm WHERE rm.room_id = r.id)::int AS member_count
         FROM room_subrooms s
         JOIN rooms r ON r.id = s.room_id
         LEFT JOIN users u ON u.id = s.created_by
        WHERE s.id = $1 AND s.deleted_at IS NULL AND r.deleted_at IS NULL`,
      [subroomId]
    );
    if (!subroom) return null;

    const members = await query<TargetMemberRow>(
      `SELECT u.id, u.username, rm.role, u.global_role
         FROM room_members rm
         JOIN users u ON u.id = rm.user_id
        WHERE rm.room_id = $1
        ORDER BY CASE rm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username ASC
        LIMIT 300`,
      [subroom.room_id]
    );

    return {
      targetType: "subroom",
      targetId: subroom.id,
      name: subroom.name,
      description: subroom.description,
      coverUrl: subroom.cover_url,
      ownerId: subroom.created_by,
      ownerUsername: subroom.creator_username,
      memberCount: subroom.member_count,
      members: members.map((member) => ({
        id: member.id,
        username: member.username,
        role: member.role,
        globalRole: member.global_role,
      })),
      isPrivate: subroom.parent_private,
      joinPolicy: subroom.parent_join_policy,
      parentRoomId: subroom.room_id,
      parentRoomName: subroom.parent_name,
      createdAt: subroom.created_at,
    };
  }

  const room = await one<{
    id: string;
    name: string;
    description: string;
    cover_url: string | null;
    is_private: boolean;
    join_policy: string;
    owner_id: string;
    owner_username: string | null;
    created_at: string;
    member_count: number;
  }>(
    `SELECT r.id, r.name, r.description, r.cover_url, r.is_private, r.join_policy,
            r.owner_id, u.username AS owner_username, r.created_at,
            (SELECT count(*) FROM room_members rm WHERE rm.room_id = r.id)::int AS member_count
       FROM rooms r
       LEFT JOIN users u ON u.id = r.owner_id
      WHERE r.id = $1 AND r.deleted_at IS NULL`,
    [roomId]
  );
  if (!room) return null;

  const members = await query<TargetMemberRow>(
    `SELECT u.id, u.username, rm.role, u.global_role
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
      WHERE rm.room_id = $1
      ORDER BY CASE rm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username ASC
      LIMIT 300`,
    [room.id]
  );

  return {
    targetType: "room",
    targetId: room.id,
    name: room.name,
    description: room.description,
    coverUrl: room.cover_url,
    ownerId: room.owner_id,
    ownerUsername: room.owner_username,
    memberCount: room.member_count,
    members: members.map((member) => ({
      id: member.id,
      username: member.username,
      role: member.role,
      globalRole: member.global_role,
    })),
    isPrivate: room.is_private,
    joinPolicy: room.join_policy,
    parentRoomId: null,
    parentRoomName: null,
    createdAt: room.created_at,
  };
}

async function conversationContext(conversationId: string): Promise<TargetContext | null> {
  const conversation = await one<{
    id: string;
    name: string | null;
    image_url: string | null;
    is_group: boolean;
    created_by: string | null;
    creator_username: string | null;
    created_at: string;
    member_count: number;
  }>(
    `SELECT c.id, c.name, c.image_url, c.is_group, c.created_by,
            u.username AS creator_username, c.created_at,
            (SELECT count(*) FROM conversation_members cm
              WHERE cm.conversation_id = c.id AND cm.left_at IS NULL)::int AS member_count
       FROM conversations c
       LEFT JOIN users u ON u.id = c.created_by
      WHERE c.id = $1 AND c.deleted_at IS NULL AND c.is_group = true`,
    [conversationId]
  );
  if (!conversation || !conversation.name?.trim()) return null;

  const members = await query<TargetMemberRow>(
    `SELECT u.id, u.username, cm.role, u.global_role
       FROM conversation_members cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.conversation_id = $1 AND cm.left_at IS NULL
      ORDER BY CASE cm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username ASC
      LIMIT 300`,
    [conversation.id]
  );

  return {
    targetType: "conversation",
    targetId: conversation.id,
    name: conversation.name,
    description: "",
    coverUrl: conversation.image_url,
    ownerId: conversation.created_by,
    ownerUsername: conversation.creator_username,
    memberCount: conversation.member_count,
    members: members.map((member) => ({
      id: member.id,
      username: member.username,
      role: member.role,
      globalRole: member.global_role,
    })),
    isPrivate: true,
    joinPolicy: null,
    parentRoomId: null,
    parentRoomName: null,
    createdAt: conversation.created_at,
  };
}

async function loadContext(targetType: ModerationTargetType, targetId: string, parentRoomId?: string | null) {
  if (targetType === "conversation") return conversationContext(targetId);
  if (targetType === "subroom") return roomContext(parentRoomId || targetId, targetId);
  return roomContext(targetId);
}

/**
 * Analisa nome/descrição e, se houver suspeita, cria uma denúncia automática
 * com captura. Nunca altera a sala nem avisa o proprietário.
 */
export async function screenContent(input: {
  targetType: ModerationTargetType;
  targetId: string;
  name: string;
  description?: string | null;
  parentRoomId?: string | null;
}): Promise<{ reportId: string; created: boolean } | null> {
  const detection = detectContent([input.name, input.description ?? ""]);
  if (!detection.detected) return null;

  const context = await loadContext(input.targetType, input.targetId, input.parentRoomId);
  if (!context) return null;

  const existing = await one<{ id: string }>(
    `SELECT id FROM reports
      WHERE source = 'automated' AND target_type = $1 AND target_id = $2
        AND status IN ('pending', 'in_review')
      LIMIT 1`,
    [input.targetType, input.targetId]
  );
  if (existing) return { reportId: existing.id, created: false };

  const reason = `Detecção automática — ${detection.labels.join(", ")}`;
  const description = `O filtro automático identificou possível ${detection.labels.join(
    ", "
  )} em ${context.targetType === "conversation" ? "um grupo privado" : context.targetType === "subroom" ? "uma sub-sala" : "uma sala"} chamada “${context.name}”. Nenhuma medida foi aplicada automaticamente. Revise a captura e decida.`;

  const snapshot = await renderModerationSnapshot({
    ...context,
    categories: detection.categories,
    labels: detection.labels,
    terms: detection.terms,
    severity: detection.severity,
    reason,
  }).catch((error) => {
    // A captura é desejável, mas a denúncia é mais importante: se a renderização
    // falhar, o alerta ainda entra no painel com todos os metadados.
    console.error("Falha ao gerar captura de moderação.", error);
    return null;
  });

  const inserted = await transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      `moderation:${input.targetType}:${input.targetId}`,
    ]);
    const duplicate = await client.query<{ id: string }>(
      `SELECT id FROM reports
        WHERE source = 'automated' AND target_type = $1 AND target_id = $2
          AND status IN ('pending', 'in_review')
        LIMIT 1`,
      [input.targetType, input.targetId]
    );
    if (duplicate.rows[0]) return { reportId: duplicate.rows[0].id, created: false };

    const result = await client.query<{ id: string }>(
      `INSERT INTO reports
         (reporter_id, target_type, target_id, reported_user_id, reason, description,
          source, severity, matched_terms, snapshot_url, snapshot)
       VALUES (NULL, $1, $2, $3, $4, $5, 'automated', $6, $7, $8, $9)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [
        input.targetType,
        input.targetId,
        context.ownerId,
        reason.slice(0, 100),
        description.slice(0, 2000),
        detection.severity,
        detection.terms,
        snapshot?.url ?? null,
        JSON.stringify({
          ...context,
          categories: detection.categories,
          labels: detection.labels,
          terms: detection.terms,
          severity: detection.severity,
          reason,
        }),
      ]
    );

    return result.rows[0]
      ? { reportId: result.rows[0].id, created: true }
      : { reportId: "", created: false };
  });

  if (!inserted.created) {
    await deleteModerationSnapshot(snapshot?.file);
    return inserted.reportId ? { reportId: inserted.reportId, created: false } : null;
  }

  const staff = await query<{ id: string }>(
    "SELECT id FROM users WHERE global_role IN ('platform_owner','admin','moderator') AND status = 'active'"
  );
  const targetLabel = input.targetType === "conversation" ? "grupo privado" : input.targetType === "subroom" ? "sub-sala" : "sala";
  await Promise.all(
    staff.map((member) =>
      createNotification({
        userId: member.id,
        actorId: null,
        type: "report_update",
        title: "Alerta automático de moderação",
        body: `Possível ${detection.labels.join(", ")} ${input.targetType === "conversation" ? "no" : "na"} ${targetLabel} “${context.name}”. A captura está no painel de denúncias.`,
        entityType: "report",
        entityId: inserted.reportId,
        data: {
          reportId: inserted.reportId,
          targetType: input.targetType,
          targetId: input.targetId,
          automated: true,
          severity: detection.severity,
          categories: detection.categories,
        },
        force: true,
      })
    )
  );

  return { reportId: inserted.reportId, created: true };
}

export type { SnapshotMember, ModerationSeverity };
