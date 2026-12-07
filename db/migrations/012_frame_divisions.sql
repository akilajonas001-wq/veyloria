-- Divisões do inventário de molduras.
--
-- Jornada do viajante: molduras liberadas com o tempo de conta (access 'time').
-- Exclusivas da equipe: molduras de access 'staff', para moderação, administração
--   e fundador.
-- Dominus: molduras de access 'founder'. Os fundadores já as possuem por cargo e
--   são os únicos que podem concedê-las a viajantes e ao restante da equipe.

UPDATE frames
   SET category = 'Dominus',
       access = 'founder'
 WHERE slug IN ('coroa-e-rosas', 'rainha-rei-da-morte', 'rei-dos-magos');

UPDATE frames
   SET category = 'Exclusivas',
       access = 'staff'
 WHERE slug IN ('celestial-dourada', 'grimorio-arconte');
