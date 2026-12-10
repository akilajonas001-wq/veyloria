export type GlobalRole = "platform_owner" | "admin" | "moderator" | "user";
export type AccountStatus = "active" | "suspended" | "banned";
export type RoomRole = "owner" | "admin" | "member";
export type Presence = "online" | "away" | "offline" | "invisible";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  global_role: GlobalRole;
  status: AccountStatus;
  created_at: string;
  last_seen_at: string;
  rpg_name: string | null;
  status_text: string | null;
  bio: string;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  cover_url: string | null;
  cover_position: number;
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
  presence_status: "online" | "away" | "invisible";
  online_privacy: "all" | "friends" | "nobody";
  theme: "dark" | "light";
  reduced_motion: boolean;
  interface_scale: number;
}

export interface PublicUser {
  id: string;
  username: string;
  rpg_name: string | null;
  status_text: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  equipped_frame_id: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: Presence;
  created_at: string;
}

export interface StyledTitle {
  id: string;
  text: string;
  style: {
    color: string;
    font: string;
    effect: string;
    size: number;
  };
  equipped?: boolean;
  user_title_id?: string;
  granted_by?: string | null;
  is_official?: boolean;
}

export interface RoomSummary {
  id: string;
  public_id: string;
  invite_code: string;
  name: string;
  description: string;
  cover_url: string | null;
  background_url: string | null;
  background_overlay: number;
  background_position: string;
  is_private: boolean;
  join_policy: "open" | "request" | "invite_only";
  owner_id: string;
  owner_username: string;
  owner_avatar: string | null;
  member_count: number;
  role: RoomRole | null;
  created_at: string;
  last_activity_at: string;
}

export interface RoomMessage {
  id: string;
  seq: string;
  room_id: string;
  author_id: string;
  content: string;
  kind: "text" | "ic" | "ooc" | "system";
  image_url: string | null;
  is_highlighted: boolean;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  role: RoomRole;
  titles?: StyledTitle[];
}

export interface NotificationRow {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  actor_username: string | null;
  actor_avatar: string | null;
}

export interface ConversationSummary {
  id: string;
  name: string | null;
  image_url: string | null;
  is_group: boolean;
  created_by: string | null;
  updated_at: string;
  role: "owner" | "admin" | "member";
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  muted_until: string | null;
  other_username?: string | null;
  other_avatar?: string | null;
  other_id?: string | null;
  other_presence?: Presence;
}

export interface PrivateMessage {
  id: string;
  seq: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  image_url: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  username: string;
  avatar_url: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
}
