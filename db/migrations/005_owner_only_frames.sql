-- Molduras exclusivas do dono da plataforma.
-- Elas não entram no inventário de usuários comuns e só podem ser vistas/equipadas
-- por contas com global_role = 'platform_owner'.

ALTER TABLE frames ADD COLUMN IF NOT EXISTS owner_only boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS frames_owner_only_idx ON frames (owner_only) WHERE owner_only;

INSERT INTO frames (slug, name, category, description, image_url, is_builtin, is_active, owner_only)
VALUES
  ('celestial-dourada', 'Celestial Dourada', 'Exclusivas',
   'Uma auréola de ouro e cristais celestiais, reservada aos arcontes de Veyloria.',
   '/uploads/frames/celestial-dourada.png', false, true, true),
  ('coroa-e-rosas', 'Coroa e Rosas', 'Exclusivas',
   'Coroa gótica entrelaçada por rosas, símbolo de realeza eterna.',
   '/uploads/frames/gotica-coroa-rosas.png', false, true, true),
  ('rainha-rei-da-morte', 'Rainha, Rei da Morte', 'Exclusivas',
   'A coroa sombria da rainha e do rei da morte.',
   '/uploads/frames/gotica-rainha-rei-morte.png', false, true, true),
  ('grimorio-arconte', 'Grimório Arconte', 'Exclusivas',
   'Moldura demoníaca com grimório, para os guardiões dos segredos arcanos.',
   '/uploads/frames/gotica-grimorio-arconte.png', false, true, true),
  ('rei-dos-magos', 'Rei dos Magos', 'Exclusivas',
   'O chapéu e o grimório do rei dos magos, forjados em vermelho e prata.',
   '/uploads/frames/rei-dos-magos.png', false, true, true)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  image_url = EXCLUDED.image_url,
  is_active = true,
  owner_only = true;

-- Novos usuários recebem todas as molduras gratuitas, exceto as exclusivas do dono.
-- O dono recebe também as exclusivas.
CREATE OR REPLACE FUNCTION handle_new_user() RETURNS trigger AS $$
BEGIN
  INSERT INTO profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_settings (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO user_frames (user_id, frame_id, granted_by)
    SELECT NEW.id, f.id, NEW.id FROM frames f
     WHERE f.is_active = true
       AND (f.owner_only = false OR NEW.global_role = 'platform_owner')
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Donos atuais recebem as molduras exclusivas.
INSERT INTO user_frames (user_id, frame_id, granted_by)
  SELECT u.id, f.id, u.id
    FROM users u
    CROSS JOIN frames f
   WHERE u.global_role = 'platform_owner' AND f.owner_only = true
  ON CONFLICT DO NOTHING;
