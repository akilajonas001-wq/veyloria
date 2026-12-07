import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { SettingsView, type SettingsProfile, type SettingsPreferences } from "@/components/settings/settings-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const user = await requireUser();

  const [account, profile, settings, sessions] = await Promise.all([
    one<{ username: string; email: string; global_role: string; created_at: string; last_seen_at: string }>(
      "SELECT username, email, global_role, created_at, last_seen_at FROM users WHERE id = $1",
      [user.id]
    ),
    one<SettingsProfile & { equipped_frame_id: string | null; frame_name: string | null }>(
      `SELECT p.rpg_name, p.status_text, p.bio, p.avatar_url, p.cover_url, p.avatar_framing,
              p.cover_position, p.accent_color, p.equipped_frame_id, f.css_class AS frame_css_class,
              f.image_url AS frame_image_url, f.name AS frame_name, cf.css_class AS cover_frame_css_class
         FROM profiles p
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
         LEFT JOIN frames cf ON cf.id = p.equipped_cover_frame_id
        WHERE p.user_id = $1`,
      [user.id]
    ),
    one<{
      friend_requests_privacy: SettingsPreferences["friendRequestsPrivacy"];
      dm_privacy: SettingsPreferences["dmPrivacy"];
      comments_privacy: SettingsPreferences["commentsPrivacy"];
      friends_list_privacy: SettingsPreferences["friendsListPrivacy"];
      online_privacy: SettingsPreferences["onlinePrivacy"];
      invites_privacy: SettingsPreferences["invitesPrivacy"];
      profile_details_privacy: SettingsPreferences["profileDetailsPrivacy"];
      presence_status: SettingsPreferences["presenceStatus"];
      show_read_receipts: boolean;
      notify_friend_requests: boolean;
      notify_room_invites: boolean;
      notify_profile_likes: boolean;
      notify_comment_likes: boolean;
      notify_comments: boolean;
      notify_private_messages: boolean;
      notify_moderation: boolean;
      notify_rooms: boolean;
      notify_titles_frames: boolean;
      reduced_motion: boolean;
      interface_scale: number;
      profile_section_order: string[];
    }>(
      `SELECT friend_requests_privacy, dm_privacy, comments_privacy, friends_list_privacy,
              online_privacy, invites_privacy, profile_details_privacy, presence_status,
              show_read_receipts, notify_friend_requests, notify_room_invites, notify_profile_likes,
              notify_comment_likes, notify_comments, notify_private_messages, notify_moderation,
              notify_rooms, notify_titles_frames, reduced_motion, interface_scale, profile_section_order
         FROM user_settings WHERE user_id = $1`,
      [user.id]
    ),
    one<{ count: string }>(
      "SELECT count(*)::text AS count FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()",
      [user.id]
    ),
  ]);

  const preferences: SettingsPreferences = {
    friendRequestsPrivacy: settings?.friend_requests_privacy ?? "all",
    dmPrivacy: settings?.dm_privacy ?? "all",
    commentsPrivacy: settings?.comments_privacy ?? "all",
    friendsListPrivacy: settings?.friends_list_privacy ?? "all",
    onlinePrivacy: settings?.online_privacy ?? "all",
    invitesPrivacy: settings?.invites_privacy ?? "friends",
    profileDetailsPrivacy: settings?.profile_details_privacy ?? "all",
    presenceStatus: settings?.presence_status ?? "online",
    showReadReceipts: Boolean(settings?.show_read_receipts ?? true),
    notifyFriendRequests: Boolean(settings?.notify_friend_requests ?? true),
    notifyRoomInvites: Boolean(settings?.notify_room_invites ?? true),
    notifyProfileLikes: Boolean(settings?.notify_profile_likes ?? true),
    notifyCommentLikes: Boolean(settings?.notify_comment_likes ?? true),
    notifyComments: Boolean(settings?.notify_comments ?? true),
    notifyPrivateMessages: Boolean(settings?.notify_private_messages ?? true),
    notifyModeration: Boolean(settings?.notify_moderation ?? true),
    notifyRooms: Boolean(settings?.notify_rooms ?? true),
    notifyTitlesFrames: Boolean(settings?.notify_titles_frames ?? true),
    reducedMotion: Boolean(settings?.reduced_motion ?? false),
    interfaceScale: Number(settings?.interface_scale ?? 108),
    profileSectionOrder: Array.isArray(settings?.profile_section_order)
      ? settings.profile_section_order
      : ["about", "sheets", "friends", "comments"],
  };

  return (
    <SettingsView
      account={{
        username: account?.username ?? user.username,
        email: account?.email ?? user.email,
        global_role: account?.global_role ?? user.global_role,
        created_at: account ? new Date(account.created_at).toISOString() : "",
        last_seen_at: account ? new Date(account.last_seen_at).toISOString() : "",
      }}
      profile={{
        username: user.username,
        rpg_name: profile?.rpg_name ?? null,
        status_text: profile?.status_text ?? null,
        bio: profile?.bio ?? "",
        avatar_url: profile?.avatar_url ?? null,
        cover_url: profile?.cover_url ?? null,
        avatar_framing: profile?.avatar_framing ?? { x: 50, y: 50, zoom: 1 },
        cover_position: profile?.cover_position ?? 50,
        accent_color: profile?.accent_color ?? "#d7dcf0",
        frame_css_class: profile?.frame_css_class ?? null,
        frame_image_url: profile?.frame_image_url ?? null,
        frame_name: profile?.frame_name ?? null,
        cover_frame_css_class: profile?.cover_frame_css_class ?? null,
      }}
      preferences={preferences}
      activeSessions={Number(sessions?.count ?? 1)}
    />
  );
}
