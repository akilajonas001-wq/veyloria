-- Segundo efeito temático das molduras de perfil.
-- O estúdio permite combinar dois efeitos; o primeiro usa as colunas effect_*,
-- o segundo usa effect2_*. As cores continuam em variáveis CSS por moldura.
ALTER TABLE frames
  ADD COLUMN IF NOT EXISTS effect2_style text,
  ADD COLUMN IF NOT EXISTS effect2_color text,
  ADD COLUMN IF NOT EXISTS effect2_intensity real NOT NULL DEFAULT 1;
