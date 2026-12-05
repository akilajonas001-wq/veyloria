-- Sub-salas: espaços internos de uma sala, com guia e chat próprio.
-- Membros comuns podem solicitar; proprietário e administradores criam direto.

CREATE TABLE room_subrooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name varchar(60) NOT NULL,
  description varchar(1200) NOT NULL DEFAULT '',
  image_url text,
  cover_url text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'rejected')),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT room_subrooms_name_len CHECK (char_length(trim(name)) BETWEEN 3 AND 60)
);

CREATE INDEX room_subrooms_room_idx
  ON room_subrooms (room_id, status, created_at)
  WHERE deleted_at IS NULL;
CREATE INDEX room_subrooms_creator_idx
  ON room_subrooms (created_by, status)
  WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX room_subrooms_name_unique
  ON room_subrooms (room_id, lower(name))
  WHERE deleted_at IS NULL AND status IN ('active', 'pending');

-- Cada mensagem pertence à sala principal (subroom_id NULL) ou a uma sub-sala.
ALTER TABLE room_messages
  ADD COLUMN subroom_id uuid REFERENCES room_subrooms(id) ON DELETE CASCADE;

CREATE INDEX room_messages_subroom_idx
  ON room_messages (subroom_id, seq DESC)
  WHERE subroom_id IS NOT NULL;
