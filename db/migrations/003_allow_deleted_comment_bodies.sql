-- Permite que comentários excluídos pela moderação tenham o conteúdo apagado.
ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_content_len;
ALTER TABLE comments
  ADD CONSTRAINT comments_content_len
  CHECK (deleted_at IS NOT NULL OR char_length(trim(content)) BETWEEN 1 AND 2000);
