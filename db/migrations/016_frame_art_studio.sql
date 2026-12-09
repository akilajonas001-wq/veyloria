-- Estúdio de molduras do fundador.
-- Guarda a arte original enviada e o enquadramento escolhido no editor.
-- A imagem servida pelo site é gerada (assada) a partir desses valores.
ALTER TABLE frames
  ADD COLUMN IF NOT EXISTS art_source_url text,
  ADD COLUMN IF NOT EXISTS art_scale real NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS art_offset_x real NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS art_offset_y real NOT NULL DEFAULT 0;
