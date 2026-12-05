-- VEYLORIA — schema inicial
-- Compatível com PostgreSQL 15+ (local e Supabase).
-- Toda autorização é aplicada no servidor da aplicação. As tabelas usam UUIDs
-- imprevisíveis, constraints e índices para impedir duplicidades e inconsistências.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE global_role AS ENUM ('platform_owner', 'admin', 'moderator', 'user');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'banned');
CREATE TYPE friendship_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled');
CREATE TYPE room_role AS ENUM ('owner', 'admin', 'member');
CREATE TYPE room_message_kind AS ENUM ('text', 'ic', 'ooc', 'system');
CREATE TYPE invite_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled');
CREATE TYPE join_request_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled');
CREATE TYPE report_status AS ENUM ('pending', 'in_review', 'resolved', 'rejected');
CREATE TYPE report_target_type AS ENUM ('user', 'room', 'room_message', 'comment', 'private_message');
CREATE TYPE conversation_role AS ENUM ('owner', 'admin', 'member');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username citext NOT NULL UNIQUE,
  email citext NOT NULL UNIQUE,
  password_hash text NOT NULL,
  global_role global_role NOT NULL DEFAULT 'user',
  status account_status NOT NULL DEFAULT 'active',
  status_reason text,
  suspended_until timestamptz,
  email_verified boolean NOT NULL DEFAULT false,
  email_verification_token_hash text,
  email_verification_sent_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_username_format CHECK (username ~ '^[A-Za-z0-9_]{3,24}$'),
  CONSTRAINT users_email_format CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
CREATE INDEX users_created_idx ON users (created_at DESC);
CREATE INDEX users_username_trgm_idx ON users USING gin (username gin_trgm_ops);

CREATE TABLE frames (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  description text,
  css_class text,
  image_url text,
  is_builtin boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX frames_active_idx ON frames (is_active, category);

CREATE TABLE profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rpg_name varchar(40),
  status_text varchar(140),
  bio text NOT NULL DEFAULT '',
  avatar_url text,
  avatar_framing jsonb NOT NULL DEFAULT '{"x":50,"y":50,"zoom":1}'::jsonb,
  cover_url text,
  cover_position integer NOT NULL DEFAULT 50,
  equipped_frame_id uuid REFERENCES frames(id) ON DELETE SET NULL,
  featured_title_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_bio_len CHECK (char_length(bio) <= 3000),
  CONSTRAINT profiles_cover_position CHECK (cover_position BETWEEN 0 AND 100)
);

CREATE TABLE user_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  friend_requests_privacy text NOT NULL DEFAULT 'all' CHECK (friend_requests_privacy IN ('all','friends','nobody')),
  dm_privacy text NOT NULL DEFAULT 'all' CHECK (dm_privacy IN ('all','friends','nobody')),
  comments_privacy text NOT NULL DEFAULT 'all' CHECK (comments_privacy IN ('all','friends','nobody')),
  friends_list_privacy text NOT NULL DEFAULT 'all' CHECK (friends_list_privacy IN ('all','friends','nobody')),
  online_privacy text NOT NULL DEFAULT 'all' CHECK (online_privacy IN ('all','friends','nobody')),
  invites_privacy text NOT NULL DEFAULT 'friends' CHECK (invites_privacy IN ('all','friends','nobody')),
  profile_details_privacy text NOT NULL DEFAULT 'all' CHECK (profile_details_privacy IN ('all','friends','nobody')),
  presence_status text NOT NULL DEFAULT 'online' CHECK (presence_status IN ('online','away','invisible')),
  show_read_receipts boolean NOT NULL DEFAULT true,
  notify_friend_requests boolean NOT NULL DEFAULT true,
  notify_room_invites boolean NOT NULL DEFAULT true,
  notify_profile_likes boolean NOT NULL DEFAULT true,
  notify_comment_likes boolean NOT NULL DEFAULT true,
  notify_comments boolean NOT NULL DEFAULT true,
  notify_private_messages boolean NOT NULL DEFAULT true,
  notify_moderation boolean NOT NULL DEFAULT true,
  notify_rooms boolean NOT NULL DEFAULT true,
  notify_titles_frames boolean NOT NULL DEFAULT true,
  theme text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light')),
  reduced_motion boolean NOT NULL DEFAULT false,
  interface_scale integer NOT NULL DEFAULT 100 CHECK (interface_scale BETWEEN 85 AND 120),
  profile_section_order jsonb NOT NULL DEFAULT '["about","sheets","friends","comments"]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  user_agent text,
  ip text,
  persistent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX sessions_user_active_idx ON sessions (user_id, expires_at) WHERE revoked_at IS NULL;

CREATE TABLE password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE login_attempts (
  id bigserial PRIMARY KEY,
  identifier text NOT NULL,
  ip text,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_lookup_idx ON login_attempts (identifier, created_at DESC);

CREATE TABLE friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status friendship_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT friendships_not_self CHECK (requester_id <> addressee_id)
);
CREATE UNIQUE INDEX friendships_unique_active_pair ON friendships (
  least(requester_id, addressee_id),
  greatest(requester_id, addressee_id)
) WHERE status IN ('pending','accepted');
CREATE INDEX friendships_requester_idx ON friendships (requester_id, status);
CREATE INDEX friendships_addressee_idx ON friendships (addressee_id, status);

CREATE TABLE user_blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT blocks_not_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_idx ON user_blocks (blocked_id);

CREATE TABLE user_frames (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  frame_id uuid NOT NULL REFERENCES frames(id) ON DELETE CASCADE,
  granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX user_frames_active_unique ON user_frames (user_id, frame_id) WHERE revoked_at IS NULL;
CREATE INDEX user_frames_user_idx ON user_frames (user_id) WHERE revoked_at IS NULL;

CREATE TABLE titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text varchar(60) NOT NULL,
  style jsonb NOT NULL DEFAULT '{"color":"#d7dcf0","font":"Cinzel","effect":"solid","size":18}'::jsonb,
  is_official boolean NOT NULL DEFAULT false,
  is_exclusive boolean NOT NULL DEFAULT false,
  owner_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT titles_text_nonempty CHECK (char_length(trim(text)) BETWEEN 1 AND 60)
);
CREATE INDEX titles_owner_idx ON titles (owner_user_id) WHERE deleted_at IS NULL;

CREATE TABLE user_titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_id uuid NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  equipped boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT user_titles_not_self_grant_special CHECK (true)
);
CREATE UNIQUE INDEX user_titles_active_unique ON user_titles (user_id, title_id) WHERE revoked_at IS NULL;
CREATE INDEX user_titles_user_idx ON user_titles (user_id) WHERE revoked_at IS NULL;

CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id text NOT NULL UNIQUE,
  invite_code text NOT NULL UNIQUE,
  name varchar(60) NOT NULL,
  description varchar(1200) NOT NULL DEFAULT '',
  cover_url text,
  background_url text,
  background_overlay integer NOT NULL DEFAULT 55 CHECK (background_overlay BETWEEN 0 AND 90),
  background_position text NOT NULL DEFAULT 'center',
  is_private boolean NOT NULL DEFAULT false,
  join_policy text NOT NULL DEFAULT 'open' CHECK (join_policy IN ('open','request','invite_only')),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  max_members integer NOT NULL DEFAULT 100 CHECK (max_members BETWEEN 2 AND 500),
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT rooms_public_id_format CHECK (public_id ~ '^VLR-[A-Z0-9]{8}$'),
  CONSTRAINT rooms_invite_code_format CHECK (invite_code ~ '^[A-Za-z0-9_-]{20,40}$')
);
CREATE INDEX rooms_public_idx ON rooms (public_id) WHERE deleted_at IS NULL;
CREATE INDEX rooms_owner_idx ON rooms (owner_id) WHERE deleted_at IS NULL;
CREATE INDEX rooms_public_listing_idx ON rooms (is_private, last_activity_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX rooms_name_trgm_idx ON rooms USING gin (name gin_trgm_ops);

CREATE TABLE room_members (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role room_role NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  notifications_muted boolean NOT NULL DEFAULT false,
  PRIMARY KEY (room_id, user_id)
);
CREATE UNIQUE INDEX room_single_owner_idx ON room_members (room_id) WHERE role = 'owner';
CREATE INDEX room_members_user_idx ON room_members (user_id);

CREATE TABLE room_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status invite_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT room_invite_not_self CHECK (inviter_id <> invitee_id)
);
CREATE UNIQUE INDEX room_invites_pending_unique ON room_invitations (room_id, invitee_id) WHERE status = 'pending';
CREATE INDEX room_invites_invitee_idx ON room_invitations (invitee_id, status);

CREATE TABLE room_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status join_request_status NOT NULL DEFAULT 'pending',
  message varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz
);
CREATE UNIQUE INDEX room_join_requests_pending_unique ON room_join_requests (room_id, user_id) WHERE status = 'pending';

CREATE TABLE room_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigserial UNIQUE NOT NULL,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  kind room_message_kind NOT NULL DEFAULT 'text',
  image_url text,
  is_highlighted boolean NOT NULL DEFAULT false,
  edited_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT room_messages_content_len CHECK (char_length(content) <= 10000),
  CONSTRAINT room_messages_has_body CHECK (char_length(trim(content)) > 0 OR image_url IS NOT NULL)
);
CREATE INDEX room_messages_room_idx ON room_messages (room_id, seq DESC);
CREATE INDEX room_messages_author_idx ON room_messages (author_id);

CREATE TABLE room_mutes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  muted_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  lifted_at timestamptz,
  lifted_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX room_mutes_active_unique ON room_mutes (room_id, user_id) WHERE lifted_at IS NULL;
CREATE INDEX room_mutes_lookup_idx ON room_mutes (room_id, user_id, expires_at DESC);

CREATE TABLE moderation_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  admin_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason varchar(500) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  revoked_reason varchar(300),
  CONSTRAINT warnings_not_self CHECK (admin_id <> target_id)
);
CREATE INDEX warnings_target_idx ON moderation_warnings (room_id, target_id, revoked_at);
CREATE INDEX warnings_admin_idx ON moderation_warnings (room_id, admin_id, target_id, created_at DESC);
-- A regra de 24h por administrador/alvo/sala é imposta na aplicação dentro de
-- transação com advisory lock, evitando duplicação sob concorrência.

CREATE TABLE room_bans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  banned_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason varchar(500) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  lifted_at timestamptz,
  lifted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  warning_ids uuid[] NOT NULL DEFAULT '{}'
);
CREATE UNIQUE INDEX room_bans_active_unique ON room_bans (room_id, user_id) WHERE lifted_at IS NULL;
CREATE INDEX room_bans_lookup_idx ON room_bans (room_id, user_id, expires_at DESC);

CREATE TABLE moderation_logs (
  id bigserial PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_id uuid REFERENCES users(id) ON DELETE SET NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moderation_logs_room_idx ON moderation_logs (room_id, created_at DESC);

CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content varchar(2000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT comments_content_len CHECK (char_length(trim(content)) BETWEEN 1 AND 2000)
);
CREATE INDEX comments_profile_idx ON comments (profile_user_id, created_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE comment_likes (
  comment_id uuid NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE profile_likes (
  profile_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_user_id, user_id),
  CONSTRAINT profile_likes_not_self CHECK (profile_user_id <> user_id)
);

CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  entity_type text,
  entity_id text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL AND deleted_at IS NULL;

CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80),
  image_url text,
  is_group boolean NOT NULL DEFAULT false,
  dm_key text UNIQUE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX conversations_updated_idx ON conversations (updated_at DESC);

CREATE TABLE conversation_members (
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role conversation_role NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  muted_until timestamptz,
  hidden_at timestamptz,
  left_at timestamptz,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX conversation_members_user_idx ON conversation_members (user_id) WHERE left_at IS NULL;

CREATE TABLE private_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigserial UNIQUE NOT NULL,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  image_url text,
  edited_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT private_messages_content_len CHECK (char_length(content) <= 10000),
  CONSTRAINT private_messages_has_body CHECK (char_length(trim(content)) > 0 OR image_url IS NOT NULL)
);
CREATE INDEX private_messages_conversation_idx ON private_messages (conversation_id, seq DESC);

CREATE TABLE rpg_sheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id uuid REFERENCES rooms(id) ON DELETE CASCADE,
  name varchar(60) NOT NULL DEFAULT 'Ficha geral',
  is_default boolean NOT NULL DEFAULT false,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX rpg_sheets_default_unique ON rpg_sheets (user_id) WHERE is_default = true AND deleted_at IS NULL;
CREATE INDEX rpg_sheets_user_idx ON rpg_sheets (user_id) WHERE deleted_at IS NULL;
CREATE INDEX rpg_sheets_room_idx ON rpg_sheets (user_id, room_id) WHERE deleted_at IS NULL;

CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type report_target_type NOT NULL,
  target_id uuid,
  reported_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason varchar(100) NOT NULL,
  description varchar(2000) NOT NULL,
  status report_status NOT NULL DEFAULT 'pending',
  resolution_note varchar(1000),
  handled_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX reports_pending_unique ON reports (reporter_id, target_type, target_id)
  WHERE status IN ('pending','in_review') AND target_id IS NOT NULL;
CREATE INDEX reports_status_idx ON reports (status, created_at DESC);
CREATE INDEX reports_reported_user_idx ON reports (reported_user_id, created_at DESC);

CREATE TABLE admin_logs (
  id bigserial PRIMARY KEY,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_logs_created_idx ON admin_logs (created_at DESC);

CREATE TABLE favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('room','profile')),
  target_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, target_type, target_id)
);

CREATE TABLE recent_rooms (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  last_visited_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, room_id)
);
CREATE INDEX recent_rooms_user_idx ON recent_rooms (user_id, last_visited_at DESC);

CREATE TABLE events (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  room_id uuid REFERENCES rooms(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations(id) ON DELETE CASCADE,
  type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_user_idx ON events (user_id, id);
CREATE INDEX events_room_idx ON events (room_id, id);
CREATE INDEX events_conversation_idx ON events (conversation_id, id);

CREATE TABLE IF NOT EXISTS app_meta (
  key text PRIMARY KEY,
  value text NOT NULL
);

-- Atualiza updated_at automaticamente.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER profiles_updated BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER user_settings_updated BEFORE UPDATE ON user_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER titles_updated BEFORE UPDATE ON titles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER rooms_updated BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER comments_updated BEFORE UPDATE ON comments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER conversations_updated BEFORE UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER rpg_sheets_updated BEFORE UPDATE ON rpg_sheets FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER reports_updated BEFORE UPDATE ON reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Cria perfil, configurações e inventário inicial para todo usuário.
CREATE OR REPLACE FUNCTION handle_new_user() RETURNS trigger AS $$
BEGIN
  INSERT INTO profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_settings (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_frames (user_id, frame_id, granted_by)
    SELECT NEW.id, f.id, NEW.id FROM frames f
    WHERE f.is_builtin = true AND f.slug IN ('iniciado','observador')
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_after_insert AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Molduras iniciais. A renderização usa CSS; image_url permite PNG/GIF personalizado.
INSERT INTO frames (slug, name, category, description, css_class, is_builtin) VALUES
  ('iniciado', 'Iniciado', 'Místicas', 'A aurora de quem acaba de chegar a Veyloria.', 'frame-iniciado', true),
  ('observador', 'Observador', 'Sombrias', 'Para quem prefere estudar o universo antes de agir.', 'frame-observador', true),
  ('celestial', 'Guardião Celestial', 'Celestiais', 'Asas de luz gravadas em prata.', 'frame-celestial', true),
  ('abissal', 'Herdeiro do Abismo', 'Demoníacas', 'Chamas violetas de um pacto antigo.', 'frame-abissal', true),
  ('real', 'Coroa de Veyloria', 'Reais', 'Ouro e autoridade.', 'frame-real', true),
  ('elemental', 'Coração Elemental', 'Elementais', 'Fogo, água, terra e ar em equilíbrio.', 'frame-elemental', true),
  ('arcano', 'Selo Arcano', 'Mágicas', 'Runas que giram ao redor da imagem.', 'frame-arcano', true),
  ('lendario', 'Lenda Viva', 'Lendárias', 'Um brilho que poucos viram.', 'frame-lendario', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO app_meta (key, value) VALUES ('schema_version', '1') ON CONFLICT (key) DO UPDATE SET value = excluded.value;
