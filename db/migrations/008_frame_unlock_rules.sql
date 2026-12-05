-- Regras de desbloqueio das molduras.
--
-- access:
--   'free'    -> liberada para todos
--   'time'    -> liberada quando a conta atinge unlock_days dias de existência
--   'staff'   -> exclusiva da equipe (moderação, administração e fundador)
--   'founder' -> exclusiva do fundador (platform_owner)
--   'grant'   -> só é liberada quando um fundador concede explicitamente
--
-- user_frames continua registrando concessões e equipamentos.

ALTER TABLE frames ADD COLUMN IF NOT EXISTS access text NOT NULL DEFAULT 'free';
ALTER TABLE frames ADD COLUMN IF NOT EXISTS unlock_days integer;

DO $$
BEGIN
  ALTER TABLE frames ADD CONSTRAINT frames_access_check
    CHECK (access IN ('free', 'time', 'staff', 'founder', 'grant'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE frames ADD CONSTRAINT frames_unlock_days_check
    CHECK (unlock_days IS NULL OR unlock_days > 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS frames_access_idx ON frames (access);

-- 1. Molduras que desbloqueiam com o tempo de conta.
UPDATE frames SET access = 'time', unlock_days = 1  WHERE slug = 'observador';
UPDATE frames SET access = 'time', unlock_days = 3  WHERE slug = 'iniciado';
UPDATE frames SET access = 'time', unlock_days = 7  WHERE slug = 'real';
UPDATE frames SET access = 'time', unlock_days = 14 WHERE slug = 'arcano';
UPDATE frames SET access = 'time', unlock_days = 21 WHERE slug = 'elemental';
UPDATE frames SET access = 'time', unlock_days = 30 WHERE slug = 'abissal';
UPDATE frames SET access = 'time', unlock_days = 60 WHERE slug = 'lendario';
UPDATE frames SET access = 'time', unlock_days = 90 WHERE slug = 'celestial';

-- 2. Molduras exclusivas.
--    A equipe recebe as duas primeiras; o Rei dos Magos é exclusivo do fundador.
--    Coroa e Rosas e Rainha, Rei da Morte só existem por concessão de um fundador.
UPDATE frames SET access = 'staff'   WHERE slug IN ('celestial-dourada', 'grimorio-arconte');
UPDATE frames SET access = 'founder' WHERE slug = 'rei-dos-magos';
UPDATE frames SET access = 'grant'   WHERE slug IN ('coroa-e-rosas', 'rainha-rei-da-morte');

-- 3. Novos usuários recebem apenas as molduras livres.
--    As demais são calculadas na hora (tempo/cargo) ou concedidas depois.
CREATE OR REPLACE FUNCTION handle_new_user() RETURNS trigger AS $$
BEGIN
  INSERT INTO profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_settings (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_frames (user_id, frame_id, granted_by)
    SELECT NEW.id, f.id, NEW.id FROM frames f
     WHERE f.is_active = true AND f.access = 'free'
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. Remove o antigo conceito de "moldura do dono"; agora a regra é o campo access.
DROP INDEX IF EXISTS frames_owner_only_idx;
ALTER TABLE frames DROP COLUMN IF EXISTS owner_only;
