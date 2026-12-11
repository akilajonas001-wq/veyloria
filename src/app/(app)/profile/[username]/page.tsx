import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BookOpenText,
  CalendarDays,
  Heart,
  MessageSquare,
  ShieldBan,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { isFriend, presenceExpr, privacyAllows } from "@/lib/permissions";
import { getEquippedTitlesForUsers } from "@/lib/titles-query";
import { sanitizeTitleStyle } from "@/lib/titles";
import { Avatar } from "@/components/avatar";
import { TitleRow } from "@/components/styled-title";
import { ProfileTitleShowcase } from "@/components/profile/profile-title-showcase";
import { CommentSection, type CommentItem } from "@/components/profile/comment-section";
import { ProfileActions } from "@/components/profile/profile-actions";
import { ProfileEditButton } from "@/components/profile/profile-edit-button";
import { ProfileLikeButton } from "@/components/profile/profile-like-button";
import { TitleManager, type OwnedTitle } from "@/components/profile/title-manager";
import { RoleManager } from "@/components/profile/role-manager";
import { FrameInventory } from "@/components/profile/frame-inventory";
import { CoverFrameStage } from "@/components/profile/cover-frame-stage";
import { FrameGrants } from "@/components/profile/frame-grants";
import { SheetManager, type SheetItem } from "@/components/profile/sheet-manager";
import { EmptyState } from "@/components/ui/empty-state";
import { accentTextStyle, hexToRgba, resolveProfileAccent } from "@/lib/profile-color";
import { canViewFrameGroup, frameGroupOf, frameUnlockState, parseFrameEffectStyle } from "@/lib/frames";
import { formatDate, getPresenceLabel, isAdminRole, isStaffRole, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  return { title: `#${username}` };
}

type ProfileRow = {
  id: string;
  username: string;
  global_role: string;
  created_at: string;
  last_seen_at: string;
  rpg_name: string | null;
  status_text: string | null;
  bio: string;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  cover_url: string | null;
  cover_position: number;
  accent_color: string;
  equipped_frame_id: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  frame_name: string | null;
  frame_display: number | string | null;
  frame_effect_style: string | null;
  frame_effect_color: string | null;
  frame_effect_intensity: number | string | null;
  frame_effect2_style: string | null;
  frame_effect2_color: string | null;
  frame_effect2_intensity: number | string | null;
  equipped_cover_frame_id: string | null;
  cover_frame_css_class: string | null;
  cover_frame_name: string | null;
  cover_frame_scale: number | string | null;
  cover_frame_offset_x: number | string | null;
  cover_frame_offset_y: number | string | null;
  cover_frame_stretch_x: number | string | null;
  cover_frame_stretch_y: number | string | null;
  cover_frame_color: string | null;
  cover_frame_effect_style: string | null;
  cover_frame_effect_color: string | null;
  cover_frame_effect_intensity: number | string | null;
  cover_frame_effect2_style: string | null;
  cover_frame_effect2_color: string | null;
  cover_frame_effect2_intensity: number | string | null;
  presence: string;
  friend_requests_privacy: string;
  dm_privacy: string;
  comments_privacy: string;
  friends_list_privacy: string;
  online_privacy: string;
  profile_details_privacy: string;
  profile_section_order: string[];
};

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const viewer = await requireUser();
  const { username } = await params;

  const profile = await one<ProfileRow>(
    `SELECT u.id, u.username, u.global_role, u.created_at, u.last_seen_at,
            p.rpg_name, p.status_text, p.bio, p.avatar_url, p.avatar_framing,
            p.cover_url, p.cover_position, p.accent_color, p.equipped_frame_id,
            f.css_class AS frame_css_class, f.image_url AS frame_image_url, f.name AS frame_name,
            f.art_display AS frame_display,
            f.effect_style AS frame_effect_style, f.effect_color AS frame_effect_color,
            f.effect_intensity AS frame_effect_intensity,
            f.effect2_style AS frame_effect2_style, f.effect2_color AS frame_effect2_color,
            f.effect2_intensity AS frame_effect2_intensity,
            p.equipped_cover_frame_id, cf.css_class AS cover_frame_css_class, cf.name AS cover_frame_name,
            cf.cover_scale AS cover_frame_scale, cf.cover_offset_x AS cover_frame_offset_x,
            cf.cover_offset_y AS cover_frame_offset_y, cf.cover_stretch_x AS cover_frame_stretch_x,
            cf.cover_stretch_y AS cover_frame_stretch_y, cf.cover_color AS cover_frame_color,
            cf.effect_style AS cover_frame_effect_style, cf.effect_color AS cover_frame_effect_color,
            cf.effect_intensity AS cover_frame_effect_intensity,
            cf.effect2_style AS cover_frame_effect2_style, cf.effect2_color AS cover_frame_effect2_color,
            cf.effect2_intensity AS cover_frame_effect2_intensity,
            ${presenceExpr("u", "us")} AS presence,
            us.friend_requests_privacy, us.dm_privacy, us.comments_privacy,
            us.friends_list_privacy, us.online_privacy, us.profile_details_privacy,
            us.profile_section_order
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       JOIN user_settings us ON us.user_id = u.id
       LEFT JOIN frames f ON f.id = p.equipped_frame_id
       LEFT JOIN frames cf ON cf.id = p.equipped_cover_frame_id
      WHERE u.username = $1 AND u.status = 'active'
      LIMIT 1`,
    [username]
  );
  if (!profile) notFound();

  const accent = resolveProfileAccent(profile.accent_color);
  const isSelf = viewer.id === profile.id;
  const staff = isStaffRole(viewer.global_role);
  const canManageTitles = isAdminRole(viewer.global_role);
  const isPlatformOwner = viewer.global_role === "platform_owner";
  const [blockedByViewer, blockedByTarget, friend, friendship] = await Promise.all([
    one("SELECT 1 FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2", [viewer.id, profile.id]).then(Boolean),
    one("SELECT 1 FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2", [profile.id, viewer.id]).then(Boolean),
    isFriend(viewer.id, profile.id),
    one<{ id: string; requester_id: string; addressee_id: string; status: string }>(
      `SELECT id, requester_id, addressee_id, status FROM friendships
        WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))
          AND status IN ('pending','accepted')
        ORDER BY created_at DESC LIMIT 1`,
      [viewer.id, profile.id]
    ),
  ]);

  const detailsVisible = isSelf || staff || privacyAllows(profile.profile_details_privacy, viewer.id, profile.id, friend);
  const friendsVisible = isSelf || staff || privacyAllows(profile.friends_list_privacy, viewer.id, profile.id, friend);
  const canComment = !blockedByTarget && (isSelf || privacyAllows(profile.comments_privacy, viewer.id, profile.id, friend));
  const blocked = blockedByViewer || blockedByTarget;
  const relationship = {
    friend,
    pendingSent: friendship?.status === "pending" && friendship.requester_id === viewer.id,
    pendingReceived: friendship?.status === "pending" && friendship.addressee_id === viewer.id,
    friendshipId: friendship?.id ?? null,
    blocked: blockedByViewer,
  };

  const [
    equippedMap,
    ownedTitles,
    friendRows,
    commentRows,
    likeRow,
    likedRow,
    stats,
    sheetRows,
    sheetRooms,
    allFrames,
    grantableFrames,
    warningRows,
  ] = await Promise.all([
    getEquippedTitlesForUsers([profile.id]),
    isSelf || staff
      ? query<{
          user_title_id: string;
          title_id: string;
          text: string;
          style: unknown;
          equipped: boolean;
          hidden: boolean;
          is_official: boolean;
          owner_user_id: string | null;
          created_by: string | null;
        }>(
          `SELECT ut.id AS user_title_id, ut.title_id, t.text, t.style, ut.equipped, ut.hidden,
                  t.is_official, t.owner_user_id, t.created_by
             FROM user_titles ut JOIN titles t ON t.id = ut.title_id
            WHERE ut.user_id = $1 AND ut.revoked_at IS NULL AND t.deleted_at IS NULL
            ORDER BY ut.granted_at ASC`,
          [profile.id]
        )
      : Promise.resolve([]),
    friendsVisible
      ? query<{
          id: string;
          username: string;
          rpg_name: string | null;
          avatar_url: string | null;
          avatar_framing: { x: number; y: number; zoom: number };
          frame_css_class: string | null;
          frame_image_url: string | null;
          presence: string;
        }>(
          `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
                  f.css_class AS frame_css_class, f.image_url AS frame_image_url,
                  ${presenceExpr("u", "us")} AS presence
             FROM friendships fr
             JOIN users u ON u.id = CASE WHEN fr.requester_id = $1 THEN fr.addressee_id ELSE fr.requester_id END
             JOIN profiles p ON p.user_id = u.id
             JOIN user_settings us ON us.user_id = u.id
             LEFT JOIN frames f ON f.id = p.equipped_frame_id
            WHERE fr.status = 'accepted' AND (fr.requester_id = $1 OR fr.addressee_id = $1)
              AND u.status = 'active'
            ORDER BY u.username ASC
            LIMIT 24`,
          [profile.id]
        )
      : Promise.resolve([]),
    query<{
      id: string;
      author_id: string;
      content: string;
      created_at: string;
      updated_at: string;
      username: string;
      rpg_name: string | null;
      avatar_url: string | null;
      frame_css_class: string | null;
      frame_image_url: string | null;
      like_count: string;
      liked: boolean;
    }>(
      `SELECT c.id, c.author_id, c.content, c.created_at, c.updated_at,
              u.username, p.rpg_name, p.avatar_url,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              (SELECT count(*) FROM comment_likes cl WHERE cl.comment_id = c.id)::text AS like_count,
              EXISTS (SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = $1) AS liked
         FROM comments c
         JOIN users u ON u.id = c.author_id
         JOIN profiles p ON p.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE c.profile_user_id = $2 AND c.deleted_at IS NULL
        ORDER BY c.created_at DESC
        LIMIT 21`,
      [viewer.id, profile.id]
    ),
    one<{ count: string }>("SELECT count(*)::text AS count FROM profile_likes WHERE profile_user_id = $1", [profile.id]),
    one("SELECT 1 FROM profile_likes WHERE profile_user_id = $1 AND user_id = $2", [profile.id, viewer.id]).then(Boolean),
    one<{ friends: string; rooms: string; comments: string; posts: string }>(
      `SELECT
        (SELECT count(*) FROM friendships WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1))::text AS friends,
        (SELECT count(*) FROM room_members rm JOIN rooms r ON r.id = rm.room_id WHERE rm.user_id = $1 AND r.deleted_at IS NULL)::text AS rooms,
        (SELECT count(*) FROM comments WHERE profile_user_id = $1 AND deleted_at IS NULL)::text AS comments,
        (SELECT count(*) FROM room_messages WHERE author_id = $1 AND deleted_at IS NULL)::text AS posts`,
      [profile.id]
    ),
    detailsVisible
      ? query<{
          id: string;
          name: string;
          room_id: string | null;
          room_name: string | null;
          is_default: boolean;
          data: Record<string, string>;
          content: string;
          image_url: string | null;
          background_url: string | null;
          updated_at: string;
        }>(
          `SELECT s.id, s.name, s.room_id, r.name AS room_name, s.is_default, s.data, s.content,
                  s.image_url, s.background_url, s.updated_at
             FROM rpg_sheets s
             LEFT JOIN rooms r ON r.id = s.room_id
            WHERE s.user_id = $1 AND s.deleted_at IS NULL
              ${isSelf || staff ? "" : "AND (s.room_id IS NULL OR EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = s.room_id AND rm.user_id = $2))"}
            ORDER BY s.is_default DESC, s.created_at ASC`,
          isSelf || staff ? [profile.id] : [profile.id, viewer.id]
        )
      : Promise.resolve([]),
    isSelf
      ? query<{ id: string; name: string }>(
          `SELECT r.id, r.name FROM room_members rm JOIN rooms r ON r.id = rm.room_id
            WHERE rm.user_id = $1 AND r.deleted_at IS NULL ORDER BY r.name ASC`,
          [profile.id]
        )
      : Promise.resolve([]),
    isSelf
      ? query<{
          id: string;
          name: string;
          category: string;
          description: string | null;
          css_class: string | null;
          image_url: string | null;
          access: string;
          unlock_days: number | null;
          granted: boolean;
          equipped: boolean;
          kind: string;
        }>(
          `SELECT f.id, f.name, f.category, f.description, f.css_class, f.image_url,
                  f.access, f.unlock_days, f.kind,
                  EXISTS(
                    SELECT 1 FROM user_frames uf
                     WHERE uf.user_id = p.user_id AND uf.frame_id = f.id AND uf.revoked_at IS NULL
                  ) AS granted,
                  (CASE WHEN f.kind = 'cover' THEN p.equipped_cover_frame_id = f.id
                        ELSE p.equipped_frame_id = f.id END) AS equipped
             FROM frames f
             CROSS JOIN profiles p
            WHERE f.is_active = true AND p.user_id = $1
            ORDER BY CASE f.access
                       WHEN 'time' THEN 0
                       WHEN 'staff' THEN 1
                       WHEN 'founder' THEN 2
                       WHEN 'grant' THEN 3
                       ELSE 4
                     END,
                     CASE WHEN f.access = 'time' THEN f.unlock_days END ASC NULLS LAST,
                     f.category ASC, f.name ASC`,
          [profile.id]
        )
      : Promise.resolve([]),
    isPlatformOwner && !isSelf
      ? query<{
          id: string;
          name: string;
          category: string;
          css_class: string | null;
          image_url: string | null;
          access: string;
          granted: boolean;
          kind: string;
        }>(
          `SELECT f.id, f.name, f.category, f.css_class, f.image_url, f.access, f.kind,
                  EXISTS(
                    SELECT 1 FROM user_frames uf
                     WHERE uf.user_id = $1 AND uf.frame_id = f.id AND uf.revoked_at IS NULL
                  ) AS granted
             FROM frames f
            WHERE f.is_active = true AND f.access IN ('staff', 'founder', 'grant')
            ORDER BY CASE f.access WHEN 'staff' THEN 0 WHEN 'founder' THEN 1 ELSE 2 END, f.name ASC`,
          [profile.id]
        )
      : Promise.resolve([]),
    isSelf || staff
      ? query<{ sequence: number; reason: string; expires_at: string | null; created_at: string }>(
          `SELECT sequence, reason, expires_at, created_at
             FROM global_warnings
            WHERE target_id = $1 AND revoked_at IS NULL
              AND (expires_at IS NULL OR expires_at > now())
            ORDER BY created_at DESC`,
          [profile.id]
        )
      : Promise.resolve([]),
  ]);

  const titles = equippedMap.get(profile.id) ?? [];
  const managerTitles: OwnedTitle[] = ownedTitles.map((row) => ({
    userTitleId: row.user_title_id,
    titleId: row.title_id,
    text: row.text,
    style: sanitizeTitleStyle(row.style),
    equipped: row.equipped,
    hidden: row.hidden,
    isOfficial: row.is_official,
    canEdit: canManageTitles,
    canRevoke: canManageTitles || isSelf,
  }));

  const inventoryFrames = allFrames.flatMap((frame) => {
    if (frame.kind === "cover") return [];
    const state = frameUnlockState({
      access: frame.access,
      unlockDays: frame.unlock_days,
      createdAt: profile.created_at,
      role: profile.global_role,
      granted: frame.granted,
    });
    const group = frameGroupOf(frame);
    if (!canViewFrameGroup(group, profile.global_role, state.owned)) return [];
    return [
      {
        id: frame.id,
        name: frame.name,
        category: frame.category,
        group,
        kind: "profile" as const,
        description: frame.description,
        css_class: frame.css_class,
        image_url: frame.image_url,
        owned: state.owned,
        equipped: frame.equipped,
        lockLabel: state.label,
        progress: state.progress,
      },
    ];
  });

  const coverInventoryFrames = allFrames.flatMap((frame) => {
    if (frame.kind !== "cover") return [];
    const state = frameUnlockState({
      access: frame.access,
      unlockDays: frame.unlock_days,
      createdAt: profile.created_at,
      role: profile.global_role,
      granted: frame.granted,
    });
    const group = frameGroupOf(frame);
    if (!canViewFrameGroup(group, profile.global_role, state.owned)) return [];
    return [
      {
        id: frame.id,
        name: frame.name,
        category: frame.category,
        group,
        kind: "cover" as const,
        description: frame.description,
        css_class: frame.css_class,
        image_url: frame.image_url,
        owned: state.owned,
        equipped: frame.equipped,
        lockLabel: state.label,
        progress: state.progress,
      },
    ];
  });

  const framesToGrant = grantableFrames.map((frame) => ({
    ...frame,
    kind: frame.kind === "cover" ? ("cover" as const) : ("profile" as const),
    owned: frameUnlockState({
      access: frame.access,
      unlockDays: null,
      createdAt: profile.created_at,
      role: profile.global_role,
      granted: frame.granted,
    }).owned,
  }));

  const titleMap = await getEquippedTitlesForUsers(Array.from(new Set(commentRows.map((row) => row.author_id))));
  const initialComments: CommentItem[] = commentRows.slice(0, 20).reverse().map((row) => ({
    ...row,
    like_count: Number(row.like_count),
    titles: titleMap.get(row.author_id) ?? [],
  }));
  const hasMoreComments = commentRows.length > 20;

  const sheets: SheetItem[] = sheetRows.map((row) => ({
    ...row,
    data: (row.data ?? {}) as Record<string, string>,
  }));

  const sectionOrder = Array.isArray(profile.profile_section_order) ? profile.profile_section_order : ["about", "sheets", "friends", "comments"];
  const statsRow = stats ?? { friends: "0", rooms: "0", comments: "0", posts: "0" };
  const likeCount = Number(likeRow?.count ?? 0);
  const sections: Record<string, React.ReactNode> = {
    about: detailsVisible ? (
      <section id="about" className="soft-panel p-5 sm:p-6">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles size={14} className="text-gold/70" />
          <h2 className="section-title">Sobre o personagem</h2>
        </div>
        {profile.bio ? (
          <p className="message-body whitespace-pre-wrap text-[13px] leading-6 text-mist/75">{profile.bio}</p>
        ) : (
          <p className="text-[13px] text-mist/40">{isSelf ? "Sua biografia ainda está em branco. Conte ao universo quem você é." : "Este viajante ainda não escreveu sua história."}</p>
        )}
      </section>
    ) : null,
    sheets: sheets.length > 0 || isSelf ? (
      <SheetManager sheets={sheets} rooms={sheetRooms} editable={isSelf} />
    ) : null,
    friends: friendsVisible ? (
      <section id="friends" className="soft-panel p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="section-title flex items-center gap-2"><Users size={16} className="text-ice/70" /> Aliados</h2>
          <span className="text-[10px] text-mist/35">{statsRow.friends} no total</span>
        </div>
        {friendRows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-8 text-center text-[12px] text-mist/40">
            {isSelf ? "Você ainda não tem aliados. Encontre viajantes na exploração ou no seu círculo de salas." : "Nenhum aliado público por aqui."}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {friendRows.map((friendRow) => (
              <Link
                key={friendRow.id}
                href={`/profile/${friendRow.username}`}
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.015] p-2.5 transition hover:border-violet-300/20 hover:bg-white/[0.035]"
              >
                <Avatar
                  reserve="right"
                  username={friendRow.username}
                  src={friendRow.avatar_url}
                  frameClass={friendRow.frame_css_class}
                  frameImage={friendRow.frame_image_url}
                  position={friendRow.avatar_framing}
                  presence={friendRow.presence}
                  size="sm"
                />
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-semibold text-silver">#{friendRow.username}</span>
                  <span className="block truncate text-[9px] text-mist/40">{getPresenceLabel(friendRow.presence)}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    ) : null,
    comments: (
      <CommentSection
        profileUserId={profile.id}
        profileUsername={profile.username}
        initialComments={initialComments}
        initialHasMore={hasMoreComments}
        canComment={canComment}
        currentUserId={viewer.id}
        isStaffUser={staff}
        totalLikes={likeCount}
      />
    ),
  };

  return (
    <div className="profile-shell mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-9">
      {blocked ? (
        <div className="soft-panel mb-6 flex flex-col items-center gap-4 p-10 text-center sm:flex-row sm:text-left">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-rose-400/20 bg-rose-500/[0.07] text-rose-300/80"><ShieldBan size={20} /></span>
          <div>
            <h1 className="font-display text-xl text-silver">Este perfil não está disponível</h1>
            <p className="mt-1 text-sm text-mist/50">
              {blockedByViewer ? "Você bloqueou este viajante. Desbloqueie para voltar a interagir." : "Não é possível interagir com este perfil."}
            </p>
          </div>
          {blockedByViewer && (
            <div className="sm:ml-auto">
              <ProfileActions targetId={profile.id} targetUsername={profile.username} relation={relationship} />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="cover-stage relative mb-4">
            <div className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#0a0e1b] shadow-[0_36px_80px_-48px_rgba(0,0,0,.95)]">
              <div
                className="relative h-44 w-full bg-cover sm:h-60"
                style={profile.cover_url ? { backgroundImage: `url(${profile.cover_url})`, backgroundPosition: `center ${profile.cover_position}%` } : undefined}
              >
                {!profile.cover_url && (
                  <div className="relative h-full w-full bg-gradient-to-br from-[#221a4a] via-[#111731] to-[#080d18]">
                    <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_18%_28%,#fff_0_1px,transparent_1.3px),radial-gradient(circle_at_72%_58%,#c4b5fd_0_1px,transparent_1.3px),radial-gradient(circle_at_44%_80%,#7dd3fc_0_1px,transparent_1.3px)] [background-size:150px_150px,210px_210px,260px_260px]" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080d18] via-transparent to-transparent" />
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070a14] via-[#070a14]/20 to-transparent" />
                <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(88%_140%_at_0%_112%,rgba(5,8,17,.94)_0%,rgba(5,8,17,.5)_38%,transparent_74%)]" />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundImage: `radial-gradient(58% 90% at 7% 104%, ${hexToRgba(accent.raw, 0.2)} 0%, transparent 72%)` }}
                />
              </div>
            </div>

            <CoverFrameStage
              cssClass={profile.cover_frame_css_class}
              color={profile.cover_frame_color}
              transform={
                profile.cover_frame_css_class
                  ? {
                      scale: Number(profile.cover_frame_scale) || 1,
                      offsetX: Number(profile.cover_frame_offset_x) || 0,
                      offsetY: Number(profile.cover_frame_offset_y) || 0,
                      stretchX: Number(profile.cover_frame_stretch_x) || 1,
                      stretchY: Number(profile.cover_frame_stretch_y) || 1,
                    }
                  : null
              }
              effect={
                profile.cover_frame_effect_style && profile.cover_frame_effect_style !== "none"
                  ? {
                      style: parseFrameEffectStyle(profile.cover_frame_effect_style),
                      color: profile.cover_frame_effect_color ?? "#a78bfa",
                      intensity: Number(profile.cover_frame_effect_intensity ?? 1),
                    }
                  : null
              }
              effect2={
                profile.cover_frame_effect2_style && profile.cover_frame_effect2_style !== "none"
                  ? {
                      style: parseFrameEffectStyle(profile.cover_frame_effect2_style),
                      color: profile.cover_frame_effect2_color ?? "#7dd3fc",
                      intensity: Number(profile.cover_frame_effect2_intensity ?? 1),
                    }
                  : null
              }
            />

            {/* Retrato ancorado na borda inferior esquerda: metade sobre a capa, metade sobre o cartão de identidade. */}
            <div className="absolute -bottom-16 left-14 z-20 flex md:-bottom-20 md:left-12">
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 -z-10 rounded-full blur-2xl"
                style={{ background: `radial-gradient(circle, ${hexToRgba(accent.raw, 0.32)} 0%, transparent 70%)`, transform: "scale(1.85)" }}
              />
              <Avatar
                username={profile.username}
                src={profile.avatar_url}
                frameClass={profile.frame_css_class}
                frameImage={profile.frame_image_url}
                frameDisplay={Number(profile.frame_display) || 2}
                frameEffect={
                  profile.frame_effect_style && profile.frame_effect_style !== "none"
                    ? {
                        style: parseFrameEffectStyle(profile.frame_effect_style),
                        color: profile.frame_effect_color ?? "#a78bfa",
                        intensity: Number(profile.frame_effect_intensity ?? 1),
                      }
                    : null
                }
                frameEffect2={
                  profile.frame_effect2_style && profile.frame_effect2_style !== "none"
                    ? {
                        style: parseFrameEffectStyle(profile.frame_effect2_style),
                        color: profile.frame_effect2_color ?? "#7dd3fc",
                        intensity: Number(profile.frame_effect2_intensity ?? 1),
                      }
                    : null
                }
                position={profile.avatar_framing}
                size="profile"
                className="drop-shadow-[0_26px_48px_rgba(0,0,0,.82)]"
              />
            </div>
          </div>

          <div className="soft-panel relative z-10 mt-3 px-5 pb-5 pt-[7.25rem] md:py-5 md:pl-[20.5rem] md:pr-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <h1
                    className="break-words font-display text-3xl font-semibold tracking-wide sm:text-4xl"
                    style={accentTextStyle(profile.accent_color)}
                  >
                    {profile.rpg_name || `#${profile.username}`}
                  </h1>
                  {profile.global_role !== "user" && (
                    <span className="chip !gap-1 !border-gold/20 !bg-gold/[0.06] !text-[8px] text-gold/80"><Star size={8} /> {profile.global_role === "platform_owner" ? "Fundador" : profile.global_role === "admin" ? "Administração" : "Moderação"}</span>
                  )}
                </div>
                <p className="mt-1 font-mono text-[11px] sm:text-xs" style={{ color: accent.color }}>
                  #{profile.username}
                </p>
                {titles.length > 0 && (
                  <ProfileTitleShowcase titles={titles} canEdit={isSelf} className="mt-3" />
                )}
                {detailsVisible && profile.status_text && (
                  <p
                    className="mt-2 line-clamp-2 max-w-2xl font-accent text-[12px] italic leading-snug sm:text-[13px]"
                    style={{ color: accent.color }}
                  >
                    “{profile.status_text}”
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-mist/60">
                  <span className="flex items-center gap-1">{profile.presence === "online" ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> : <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />} {getPresenceLabel(profile.presence)}</span>
                  <span className="flex items-center gap-1"><CalendarDays size={10} /> Desde {formatDate(profile.created_at)}</span>
                  <span className="flex items-center gap-1"><Heart size={10} /> {likeCount} curtida{likeCount === 1 ? "" : "s"}</span>
                  {profile.last_seen_at && <span>Visto {timeAgo(profile.last_seen_at)}</span>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:w-60 lg:flex-col lg:items-stretch">
                {isSelf ? (
                  <>
                    <ProfileEditButton
                      profile={{
                        username: profile.username,
                        rpg_name: profile.rpg_name,
                        status_text: profile.status_text,
                        bio: profile.bio,
                        avatar_url: profile.avatar_url,
                        cover_url: profile.cover_url,
                        avatar_framing: profile.avatar_framing,
                        cover_position: profile.cover_position,
                        accent_color: profile.accent_color,
                        frame_css_class: profile.frame_css_class,
                        frame_image_url: profile.frame_image_url,
                        cover_frame_css_class: profile.cover_frame_css_class,
                      }}
                    />
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-center">
                      <span className="block text-[9px] uppercase tracking-[0.16em] text-mist/35">Curtidas</span>
                      <span className="font-display text-base font-semibold text-rose-200/80">{likeCount}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <ProfileLikeButton targetUserId={profile.id} liked={likedRow} count={likeCount} />
                    <ProfileActions targetId={profile.id} targetUsername={profile.username} relation={relationship} className="w-full lg:flex-col lg:items-stretch" />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mb-6 mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Aliados", value: statsRow.friends, icon: Users },
              { label: "Salas", value: statsRow.rooms, icon: BookOpenText },
              { label: "Mensagens", value: statsRow.posts, icon: MessageSquare },
              { label: "Comentários", value: statsRow.comments, icon: Heart },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="soft-panel flex items-center gap-3 px-4 py-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-500/[0.08] text-violet-300/70"><Icon size={14} /></span>
                <span>
                  <span className="block font-display text-lg font-semibold text-silver">{value}</span>
                  <span className="block text-[9px] uppercase tracking-[0.14em] text-mist/35">{label}</span>
                </span>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,.72fr)]">
            <div className="min-w-0 space-y-6">
              {(isSelf || canManageTitles) && (
                <section id="titles" className="soft-panel scroll-mt-24 p-5 sm:p-6">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="section-title flex items-center gap-2"><Sparkles size={16} className="text-gold/70" /> Títulos</h2>
                    <TitleManager
                      ownerId={profile.id}
                      ownerUsername={profile.username}
                      ownerName={profile.rpg_name || `#${profile.username}`}
                      isSelf={isSelf}
                      canGrant={canManageTitles}
                      titles={managerTitles}
                    />
                  </div>
                  {titles.length > 0 ? (
                    <TitleRow titles={titles} size="md" />
                  ) : (
                    <p className="text-[12px] text-mist/40">
                      {isSelf
                        ? canManageTitles
                          ? "Nenhum título equipado. Crie um e dê identidade ao seu personagem."
                          : "Nenhum título equipado. Títulos são concedidos pela administração de Veyloria."
                        : "Nenhum título equipado."}
                    </p>
                  )}
                </section>
              )}

              {sectionOrder.map((key) => <div key={key}>{sections[key]}</div>)}

              {!detailsVisible && (
                <EmptyState
                  icon={ShieldBan}
                  title="Detalhes privados"
                  description="Este perfil reserva a biografia e as fichas para amigos. Adicione-o para descobrir mais."
                />
              )}
            </div>

            <aside className="min-w-0 space-y-6">
              {isSelf && (inventoryFrames.length > 0 || coverInventoryFrames.length > 0) && (
                <section className="soft-panel p-5">
                  <FrameInventory
                    username={profile.username}
                    avatarUrl={profile.avatar_url}
                    framing={profile.avatar_framing}
                    coverUrl={profile.cover_url}
                    coverPosition={profile.cover_position}
                    frames={inventoryFrames}
                    coverFrames={coverInventoryFrames}
                    studio={isSelf && viewer.global_role === "platform_owner"}
                  />
                </section>
              )}

              <section className="soft-panel p-5">
                <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">Identidade</h2>
                <dl className="space-y-2.5 text-[11px]">
                  <div className="flex justify-between gap-3"><dt className="text-mist/35">Personagem</dt><dd className="text-right text-mist/70">{profile.rpg_name || "—"}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-mist/35">Nome de usuário</dt><dd className="font-mono text-mist/70">#{profile.username}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-mist/35">Presença</dt><dd className="text-mist/70">{getPresenceLabel(profile.presence)}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-mist/35">Entrada</dt><dd className="text-mist/70">{formatDate(profile.created_at)}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-mist/35">Moldura</dt><dd className="text-mist/70">{profile.frame_name || "Nenhuma"}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-mist/35">Moldura de capa</dt><dd className="text-mist/70">{profile.cover_frame_name || "Nenhuma"}</dd></div>
                </dl>
                <p className="mt-3 border-t border-white/[0.05] pt-3 text-[9px] leading-relaxed text-mist/30">
                  O nome de usuário é permanente. Apenas o nome de personagem pode ser alterado.
                </p>
              </section>

              {isPlatformOwner && !isSelf && (
                <section className="soft-panel p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold/60">
                    <Star size={12} /> Cargo do viajante
                  </h2>
                  <RoleManager userId={profile.id} username={profile.username} role={profile.global_role} />
                </section>
              )}

              {isPlatformOwner && !isSelf && grantableFrames.length > 0 && (
                <FrameGrants
                  targetId={profile.id}
                  targetUsername={profile.username}
                  avatarUrl={profile.avatar_url}
                  framing={profile.avatar_framing}
                  frames={framesToGrant}
                />
              )}

              {warningRows.length > 0 && (isSelf || staff) && (
                <section className="rounded-2xl border border-amber-300/15 bg-amber-500/[0.04] p-5">
                  <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-200/70">
                    <ShieldBan size={12} /> Advertências ativas
                  </h2>
                  <div className="space-y-2">
                    {warningRows.map((warning) => (
                      <div key={`${warning.sequence}-${warning.created_at}`} className="rounded-xl border border-amber-300/10 bg-black/10 px-3 py-2">
                        <p className="text-[11px] font-semibold text-amber-100/80">Advertência {warning.sequence} de 3</p>
                        <p className="mt-0.5 text-[10px] leading-relaxed text-mist/45">{warning.reason}</p>
                        <p className="mt-1 text-[9px] text-mist/30">
                          {warning.expires_at
                            ? `Válida até ${formatDate(warning.expires_at)}`
                            : "Sem prazo de expiração"}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[9px] leading-relaxed text-amber-200/40">
                    A terceira advertência ativa resulta em banimento permanente.
                  </p>
                </section>
              )}

              {isSelf && (
                <section className="rounded-2xl border border-violet-300/10 bg-violet-500/[0.035] p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet-200/60">Personalização</p>
                  <p className="mt-2 text-[11px] leading-relaxed text-mist/45">
                    Frames, títulos e fichas compõem sua presença no universo. Gerencie notificações, privacidade e aparência nas configurações.
                  </p>
                  <Link href="/settings" className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-violet-300 hover:text-violet-200">
                    Abrir configurações <Sparkles size={11} />
                  </Link>
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
