-- Moderação automática de conteúdo.
--
-- Denúncias automáticas não têm um denunciante humano (`reporter_id` nulo) e
-- carregam a captura da sala/grupo, a severidade e os termos que dispararam o
-- filtro. O painel administrativo decide a punição; nada é aplicado sozinho.

ALTER TABLE reports ALTER COLUMN reporter_id DROP NOT NULL;

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS severity text NOT NULL DEFAULT 'low',
  ADD COLUMN IF NOT EXISTS matched_terms text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS snapshot_url text,
  ADD COLUMN IF NOT EXISTS snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE reports
  ADD CONSTRAINT reports_source_check CHECK (source IN ('user', 'automated')),
  ADD CONSTRAINT reports_severity_check CHECK (severity IN ('low', 'medium', 'high', 'critical'));

-- Grupos privados também podem ter nome e descrição impróprios. Sub-salas
-- herdam o contexto da sala principal e entram na mesma triagem.
ALTER TYPE report_target_type ADD VALUE IF NOT EXISTS 'conversation';
ALTER TYPE report_target_type ADD VALUE IF NOT EXISTS 'subroom';

-- Evita uma enxurrada de alertas para o mesmo alvo enquanto a equipe analisa.
CREATE UNIQUE INDEX IF NOT EXISTS reports_automated_open_unique
  ON reports (source, target_type, target_id)
  WHERE source = 'automated' AND status IN ('pending', 'in_review');

CREATE INDEX IF NOT EXISTS reports_source_idx ON reports (source, created_at DESC);
