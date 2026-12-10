-- Malha livre e molduras de capa no estúdio.
--
-- `art_mesh` guarda a malha nova (esticamento global + pontos de deformação
-- livre) em JSON. As colunas art_stretch_x/art_stretch_y continuam valendo
-- para molduras antigas e como resumo do eixo global.
--
-- As molduras de capa ganham transformação própria (tamanho, posição,
-- largura/altura) e uma cor de destaque editável. Os efeitos continuam nas
-- colunas effect_* já existentes, compartilhadas pelos dois tipos.
ALTER TABLE frames
  ADD COLUMN IF NOT EXISTS art_mesh jsonb,
  ADD COLUMN IF NOT EXISTS cover_scale real NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS cover_offset_x real NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cover_offset_y real NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cover_stretch_x real NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS cover_stretch_y real NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS cover_color text;

ALTER TABLE frames
  DROP CONSTRAINT IF EXISTS frames_cover_scale_check,
  ADD CONSTRAINT frames_cover_scale_check CHECK (cover_scale >= 0.4 AND cover_scale <= 2),
  DROP CONSTRAINT IF EXISTS frames_cover_offset_check,
  ADD CONSTRAINT frames_cover_offset_check CHECK (cover_offset_x >= -100 AND cover_offset_x <= 100
    AND cover_offset_y >= -100 AND cover_offset_y <= 100),
  DROP CONSTRAINT IF EXISTS frames_cover_stretch_check,
  ADD CONSTRAINT frames_cover_stretch_check CHECK (cover_stretch_x >= 0.4 AND cover_stretch_x <= 2
    AND cover_stretch_y >= 0.4 AND cover_stretch_y <= 2),
  DROP CONSTRAINT IF EXISTS frames_cover_color_check,
  ADD CONSTRAINT frames_cover_color_check CHECK (cover_color IS NULL OR cover_color ~ '^#[0-9a-fA-F]{6}$');
