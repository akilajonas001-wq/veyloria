-- Moldura de capa "Chuva de Veyloria".
--
-- A chuva cai para fora do quadro da capa e deixa uma poça de luz no rodapé,
-- reforçando a ideia de que as molduras de capa transbordam para o perfil.

INSERT INTO frames (slug, name, category, description, css_class, is_builtin, kind, access, unlock_days)
VALUES (
  'cover-chuva',
  'Chuva de Veyloria',
  'Místicas',
  'Gotas prateadas caem além da capa e uma poça de luz se forma no rodapé do perfil.',
  'cover-frame-chuva',
  true,
  'cover',
  'time',
  42
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  css_class = EXCLUDED.css_class,
  kind = EXCLUDED.kind,
  access = EXCLUDED.access,
  unlock_days = EXCLUDED.unlock_days,
  is_active = true;
