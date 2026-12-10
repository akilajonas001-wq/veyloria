-- Malha da arte da moldura.
-- Os dois eixos podem ser esticados separadamente no estúdio. A arte é assada
-- num canvas 1200px que representa `art_display` diâmetros de avatar, o que
-- permite alargar a moldura sem cortar os ornamentos nas bordas.
ALTER TABLE frames
  ADD COLUMN IF NOT EXISTS art_stretch_x real NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS art_stretch_y real NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS art_display real NOT NULL DEFAULT 2;
