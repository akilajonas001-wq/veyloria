-- Efeitos temáticos das molduras de perfil.
-- O estilo, a cor e a intensidade são escolhidos no estúdio; a classe
-- frame-fx-<slug> leva as variáveis de cor e frame-fx-style-<estilo> escolhe
-- o efeito desenhado em CSS ao redor da arte.
ALTER TABLE frames
  ADD COLUMN IF NOT EXISTS effect_style text,
  ADD COLUMN IF NOT EXISTS effect_color text,
  ADD COLUMN IF NOT EXISTS effect_intensity real NOT NULL DEFAULT 1;

-- Celestial Dourada: raios divinos dourados.
UPDATE frames
   SET effect_style = 'holy', effect_color = '#f6d78b', effect_intensity = 1.1,
       css_class = 'frame-exclusive frame-fx-' || slug || ' frame-fx-style-holy'
 WHERE slug = 'celestial-dourada';

-- Gótica Demoníaca com Grimório: sombra espectral vermelha.
UPDATE frames
   SET effect_style = 'shadow', effect_color = '#ef4444', effect_intensity = 1.05,
       css_class = 'frame-exclusive frame-fx-' || slug || ' frame-fx-style-shadow'
 WHERE slug = 'grimorio-arconte';

-- Gótica Real com Rosas e Coroa: pétalas de rosa.
UPDATE frames
   SET effect_style = 'petals', effect_color = '#fb7185', effect_intensity = 1,
       css_class = 'frame-exclusive frame-fx-' || slug || ' frame-fx-style-petals'
 WHERE slug = 'coroa-e-rosas';

-- HUD Futurista em Ciano: anel tecnológico ciano.
UPDATE frames
   SET effect_style = 'tech', effect_color = '#22d3ee', effect_intensity = 1.15,
       css_class = 'frame-exclusive frame-fx-' || slug || ' frame-fx-style-tech'
 WHERE slug = 'hud-futurista-ciano';

-- Japonesa com Sakura e Ondas: pétalas cor-de-rosa.
UPDATE frames
   SET effect_style = 'petals', effect_color = '#f9a8d4', effect_intensity = 1.05,
       css_class = 'frame-exclusive frame-fx-' || slug || ' frame-fx-style-petals'
 WHERE slug = 'sakura-ondas';

-- Rainha, Rei da Morte: névoa espectral verde.
UPDATE frames
   SET effect_style = 'shadow', effect_color = '#86efac', effect_intensity = 1.1,
       css_class = 'frame-exclusive frame-fx-' || slug || ' frame-fx-style-shadow'
 WHERE slug = 'rainha-rei-da-morte';

-- Rei dos Magos: brilhos arcanos violeta.
UPDATE frames
   SET effect_style = 'sparkle', effect_color = '#c084fc', effect_intensity = 1.1,
       css_class = 'frame-exclusive frame-fx-' || slug || ' frame-fx-style-sparkle'
 WHERE slug = 'rei-dos-magos';
