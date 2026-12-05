-- As artes exclusivas foram normalizadas: buraco transparente centralizado,
-- com diâmetro igual a 50% do arquivo final. A classe aplica escala de 200%
-- no avatar para que o buraco coincida exatamente com a foto de perfil.
UPDATE frames
   SET css_class = 'frame-exclusive',
       image_url = regexp_replace(image_url, '\?v=[0-9]+$', '') || '?v=2'
 WHERE owner_only = true;
