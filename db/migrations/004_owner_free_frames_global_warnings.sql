-- Ajustes de propriedade da plataforma, molduras gratuitas e advertências globais.

-- 1. Advertências globais (independentes das advertências de sala).
CREATE TABLE IF NOT EXISTS global_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  admin_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_role global_role NOT NULL,
  sequence integer NOT NULL CHECK (sequence BETWEEN 1 AND 3),
  reason varchar(500) NOT NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  revoked_reason varchar(300),
  CONSTRAINT global_warnings_not_self CHECK (admin_id <> target_id)
);
CREATE INDEX IF NOT EXISTS global_warnings_target_idx
  ON global_warnings (target_id, created_at DESC) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS global_warnings_active_idx
  ON global_warnings (target_id, expires_at) WHERE revoked_at IS NULL;

-- 2. Akilajjn é o dono da plataforma. Veyloria permanece como administração.
-- A praça pública passa a pertencer ao dono.
DO $$
DECLARE
  new_owner uuid;
  plaza uuid;
BEGIN
  SELECT id INTO new_owner FROM users WHERE lower(username) = lower('Akilajjn') LIMIT 1;
  IF new_owner IS NOT NULL THEN
    UPDATE users SET global_role = 'admin'
      WHERE global_role = 'platform_owner' AND id <> new_owner;
    UPDATE users SET global_role = 'platform_owner', updated_at = now()
      WHERE id = new_owner;

    SELECT id INTO plaza FROM rooms
      WHERE name = 'Praça de Veyloria' AND deleted_at IS NULL
      ORDER BY created_at ASC LIMIT 1;

    IF plaza IS NOT NULL THEN
      -- O índice único garante apenas um proprietário por sala.
      UPDATE room_members SET role = 'member'
        WHERE room_id = plaza AND role = 'owner' AND user_id <> new_owner;
      INSERT INTO room_members (room_id, user_id, role)
        VALUES (plaza, new_owner, 'owner')
        ON CONFLICT (room_id, user_id) DO UPDATE SET role = 'owner';
      UPDATE rooms SET owner_id = new_owner, updated_at = now() WHERE id = plaza;
    END IF;
  END IF;
END $$;

-- 3. Todas as molduras ativas são gratuitas e entram no inventário de todos.
INSERT INTO user_frames (user_id, frame_id)
  SELECT u.id, f.id FROM users u CROSS JOIN frames f
   WHERE f.is_active = true
  ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION handle_new_user() RETURNS trigger AS $$
BEGIN
  INSERT INTO profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_settings (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_frames (user_id, frame_id, granted_by)
    SELECT NEW.id, f.id, NEW.id FROM frames f
     WHERE f.is_active = true
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
