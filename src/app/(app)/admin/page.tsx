import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { isStaffRole } from "@/lib/utils";
import {
  AdminView,
  type AdminLog,
  type AdminReport,
  type AdminStats,
  type AdminUser,
} from "@/components/admin/admin-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Administração" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await requireUser();
  if (!isStaffRole(viewer.global_role)) redirect("/home");

  const params = await searchParams;
  const q = (params.q || "").trim().slice(0, 80);

  const userConditions = ["1 = 1"];
  const userValues: unknown[] = [];
  if (q) {
    userValues.push(`%${q}%`);
    userConditions.push(`(u.username ILIKE $${userValues.length} OR u.email ILIKE $${userValues.length})`);
  }

  const [stats, reports, users, logs] = await Promise.all([
    one<{
      users: string;
      active_users: string;
      new_users: string;
      rooms: string;
      messages: string;
      private_messages: string;
      pending_reports: string;
      banned: string;
    }>(
      `SELECT
        (SELECT count(*) FROM users)::text AS users,
        (SELECT count(*) FROM users WHERE status = 'active')::text AS active_users,
        (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days')::text AS new_users,
        (SELECT count(*) FROM rooms WHERE deleted_at IS NULL)::text AS rooms,
        (SELECT count(*) FROM room_messages WHERE deleted_at IS NULL)::text AS messages,
        (SELECT count(*) FROM private_messages WHERE deleted_at IS NULL)::text AS private_messages,
        (SELECT count(*) FROM reports WHERE status IN ('pending','in_review'))::text AS pending_reports,
        (SELECT count(*) FROM users WHERE status = 'banned')::text AS banned`
    ),
    query<AdminReport>(
      `SELECT r.id, r.target_type, r.target_id, r.reported_user_id, r.reason, r.description,
              r.status, r.resolution_note, r.created_at, r.updated_at,
              r.source, r.severity, r.matched_terms, r.snapshot_url, r.snapshot,
              reporter.username AS reporter_username,
              reported.username AS reported_username,
              handled.username AS handled_username,
              CASE r.target_type
                WHEN 'room_message' THEN (SELECT left(rm.content, 280) FROM room_messages rm WHERE rm.id = r.target_id)
                WHEN 'private_message' THEN (SELECT left(pm.content, 280) FROM private_messages pm WHERE pm.id = r.target_id)
                WHEN 'comment' THEN (SELECT left(c.content, 280) FROM comments c WHERE c.id = r.target_id)
                WHEN 'room' THEN (SELECT rm2.name FROM rooms rm2 WHERE rm2.id = r.target_id)
                WHEN 'conversation' THEN (SELECT cv.name FROM conversations cv WHERE cv.id = r.target_id)
                WHEN 'subroom' THEN (SELECT sr.name FROM room_subrooms sr WHERE sr.id = r.target_id)
                WHEN 'user' THEN (SELECT up.status_text FROM profiles up WHERE up.user_id = r.reported_user_id)
              END AS target_preview
         FROM reports r
         LEFT JOIN users reporter ON reporter.id = r.reporter_id
         LEFT JOIN users reported ON reported.id = r.reported_user_id
         LEFT JOIN users handled ON handled.id = r.handled_by
        ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'in_review' THEN 1 ELSE 2 END, r.created_at DESC
        LIMIT 60`,
      []
    ),
    query<AdminUser>(
      `SELECT u.id, u.username, u.email, u.global_role, u.status, u.status_reason, u.suspended_until,
              u.created_at, u.last_seen_at,
              p.rpg_name, p.avatar_url,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              p.avatar_framing,
              (SELECT count(*) FROM reports rp WHERE rp.reported_user_id = u.id)::int AS report_count,
              (SELECT count(*) FROM global_warnings gw
                WHERE gw.target_id = u.id AND gw.revoked_at IS NULL
                  AND (gw.expires_at IS NULL OR gw.expires_at > now()))::int AS warning_count
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE ${userConditions.join(" AND ")}
        ORDER BY u.created_at DESC
        LIMIT 60`,
      userValues
    ),
    query<AdminLog>(
      `SELECT l.id::text, l.action, l.target_type, l.target_id, l.details, l.created_at,
              a.username AS actor_username
         FROM admin_logs l
         LEFT JOIN users a ON a.id = l.actor_id
        ORDER BY l.id DESC
        LIMIT 40`,
      []
    ),
  ]);

  const statsData: AdminStats = {
    users: Number(stats?.users ?? 0),
    activeUsers: Number(stats?.active_users ?? 0),
    newUsers: Number(stats?.new_users ?? 0),
    rooms: Number(stats?.rooms ?? 0),
    messages: Number(stats?.messages ?? 0),
    privateMessages: Number(stats?.private_messages ?? 0),
    pendingReports: Number(stats?.pending_reports ?? 0),
    banned: Number(stats?.banned ?? 0),
  };

  return (
    <AdminView
      viewerRole={viewer.global_role}
      viewerId={viewer.id}
      stats={statsData}
      reports={reports.map((report) => ({
        ...report,
        created_at: new Date(report.created_at).toISOString(),
        updated_at: new Date(report.updated_at).toISOString(),
      }))}
      users={users.map((user) => ({
        ...user,
        created_at: new Date(user.created_at).toISOString(),
        last_seen_at: new Date(user.last_seen_at).toISOString(),
        suspended_until: user.suspended_until ? new Date(user.suspended_until).toISOString() : null,
      }))}
      logs={logs.map((log) => ({ ...log, created_at: new Date(log.created_at).toISOString() }))}
      query={q}
    />
  );
}
