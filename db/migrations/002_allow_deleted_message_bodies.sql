-- Permite que mensagens excluídas (soft delete) tenham o conteúdo apagado.
-- Sem isso, o UPDATE que limpa content/image_url viola o CHECK de corpo.

ALTER TABLE room_messages DROP CONSTRAINT IF EXISTS room_messages_has_body;
ALTER TABLE room_messages
  ADD CONSTRAINT room_messages_has_body
  CHECK (deleted_at IS NOT NULL OR char_length(trim(content)) > 0 OR image_url IS NOT NULL);

ALTER TABLE private_messages DROP CONSTRAINT IF EXISTS private_messages_has_body;
ALTER TABLE private_messages
  ADD CONSTRAINT private_messages_has_body
  CHECK (deleted_at IS NOT NULL OR char_length(trim(content)) > 0 OR image_url IS NOT NULL);
