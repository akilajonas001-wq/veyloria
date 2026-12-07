-- Molduras de capa.
--
-- Reaproveitam as mesmas regras de acesso e as mesmas divisões das molduras de
-- perfil:
--   * Jornada do viajante: liberadas pelo tempo de conta.
--   * Exclusivas da equipe: liberadas para moderação, administração e fundador.
--   * Dominus: exclusivas dos fundadores, que podem concedê-las a outros.
--
-- O tipo da moldura separa o inventário de perfil do inventário de capa, e o
-- perfil guarda qual moldura de capa está equipada.

ALTER TABLE frames ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'profile';

DO $$
BEGIN
  ALTER TABLE frames ADD CONSTRAINT frames_kind_check
    CHECK (kind IN ('profile', 'cover'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS frames_kind_idx ON frames (kind, is_active, category);

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS equipped_cover_frame_id uuid REFERENCES frames(id) ON DELETE SET NULL;

INSERT INTO frames (slug, name, category, description, css_class, is_builtin, kind, access, unlock_days)
VALUES
  ('cover-bruma', 'Bruma de Veyloria', 'Místicas',
   'Uma névoa violeta abraça a capa como o primeiro amanhecer em Veyloria.',
   'cover-frame-bruma', true, 'cover', 'time', 2),
  ('cover-aurora', 'Aurora Boreal', 'Celestiais',
   'Faixas de aurora cruzam o céu, tingindo a capa de verde, ciano e violeta.',
   'cover-frame-aurora', true, 'cover', 'time', 9),
  ('cover-brasa', 'Brasa do Sul', 'Elementais',
   'Brasas do sul crepitam nas bordas, deixando um rastro de fogo e âmbar.',
   'cover-frame-brasa', true, 'cover', 'time', 18),
  ('cover-mare', 'Maré de Prata', 'Reais',
   'Ondas de prata e espuma emolduram a capa como a maré de um oceano calmo.',
   'cover-frame-mare', true, 'cover', 'time', 30),
  ('cover-selva', 'Bosque Ancestral', 'Lendárias',
   'Folhas antigas e luz de bosque crescem pelas bordas da capa.',
   'cover-frame-selva', true, 'cover', 'time', 55),
  ('cover-estelar', 'Céu Estelar', 'Lendárias',
   'Um céu profundo salpicado de estrelas gira lentamente ao redor da capa.',
   'cover-frame-estelar', true, 'cover', 'time', 90),
  ('cover-brasao', 'Brasão da Equipe', 'Exclusivas',
   'O brasão dourado da equipe de Veyloria, reservado a quem guarda o universo.',
   'cover-frame-brasao', true, 'cover', 'staff', NULL),
  ('cover-custodia', 'Custódia Arcana', 'Exclusivas',
   'Runas arcanas e luz azul protegem a capa dos guardiões do conhecimento.',
   'cover-frame-custodia', true, 'cover', 'staff', NULL),
  ('cover-trono', 'Trono de Espinhos', 'Dominus',
   'Espinhos escuros e rosas sangrentas cercam o trono dos fundadores.',
   'cover-frame-trono', true, 'cover', 'founder', NULL),
  ('cover-solar', 'Coroa Solar', 'Dominus',
   'Raios de ouro coroam a capa com o brilho do sol de Veyloria.',
   'cover-frame-solar', true, 'cover', 'founder', NULL),
  ('cover-vazio', 'Véu do Vazio', 'Dominus',
   'Um véu de estrelas mortas e vazio violeta, visível apenas para os fundadores.',
   'cover-frame-vazio', true, 'cover', 'founder', NULL)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  css_class = EXCLUDED.css_class,
  kind = EXCLUDED.kind,
  access = EXCLUDED.access,
  unlock_days = EXCLUDED.unlock_days,
  is_active = true;
