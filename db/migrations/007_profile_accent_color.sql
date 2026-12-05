-- Cor de destaque do perfil: aplicada ao nome do personagem, ao @id e à frase de status.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS accent_color varchar(7) NOT NULL DEFAULT '#d7dcf0';

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_accent_color_hex;
ALTER TABLE profiles
  ADD CONSTRAINT profiles_accent_color_hex CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$');
