-- Leitura mais confortável por padrão: a escala da interface começa em 108%.
ALTER TABLE user_settings
  ALTER COLUMN interface_scale SET DEFAULT 108;

UPDATE user_settings
   SET interface_scale = 108, updated_at = now()
 WHERE interface_scale = 100;
