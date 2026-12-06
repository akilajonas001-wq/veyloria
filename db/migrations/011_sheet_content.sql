-- Fichas passam a ser um texto livre com comandos leves, foto e fundo.
ALTER TABLE rpg_sheets
  ADD COLUMN IF NOT EXISTS content text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS background_url text;

-- Converte as fichas antigas (campos separados) para o novo formato, sem
-- perder o que já estava preenchido.
UPDATE rpg_sheets AS s
SET content = btrim(
  concat_ws(
    E'\n\n',
    CASE
      WHEN nullif(btrim(coalesce(s.data->>'character_name', ''), E' \t\n\r'), '') IS NOT NULL
        THEN '[c]' || btrim(s.data->>'character_name', E' \t\n\r')
    END,
    CASE
      WHEN nullif(concat_ws(
        ' · ',
        nullif(btrim(coalesce(s.data->>'race', ''), E' \t\n\r'), ''),
        nullif(btrim(coalesce(s.data->>'class', ''), E' \t\n\r'), ''),
        nullif(btrim(coalesce(s.data->>'age', ''), E' \t\n\r'), '')
      ), '') IS NOT NULL
        THEN '[ci]' || concat_ws(
          ' · ',
          nullif(btrim(coalesce(s.data->>'race', ''), E' \t\n\r'), ''),
          nullif(btrim(coalesce(s.data->>'class', ''), E' \t\n\r'), ''),
          nullif(btrim(coalesce(s.data->>'age', ''), E' \t\n\r'), '')
        )
    END,
    CASE
      WHEN nullif(btrim(coalesce(s.data->>'appearance', ''), E' \t\n\r'), '') IS NOT NULL
        THEN E'Aparência\n' || btrim(s.data->>'appearance', E' \t\n\r')
    END,
    CASE
      WHEN nullif(btrim(coalesce(s.data->>'personality', ''), E' \t\n\r'), '') IS NOT NULL
        THEN E'Personalidade\n' || btrim(s.data->>'personality', E' \t\n\r')
    END,
    CASE
      WHEN nullif(btrim(coalesce(s.data->>'history', ''), E' \t\n\r'), '') IS NOT NULL
        THEN E'História\n' || btrim(s.data->>'history', E' \t\n\r')
    END,
    CASE
      WHEN nullif(btrim(coalesce(s.data->>'abilities', ''), E' \t\n\r'), '') IS NOT NULL
        THEN E'Habilidades\n' || btrim(s.data->>'abilities', E' \t\n\r')
    END,
    CASE
      WHEN nullif(btrim(coalesce(s.data->>'equipment', ''), E' \t\n\r'), '') IS NOT NULL
        THEN E'Equipamentos\n' || btrim(s.data->>'equipment', E' \t\n\r')
    END,
    CASE
      WHEN nullif(btrim(coalesce(s.data->>'notes', ''), E' \t\n\r'), '') IS NOT NULL
        THEN E'Anotações\n' || btrim(s.data->>'notes', E' \t\n\r')
    END
  ),
  E' \t\n\r'
)
WHERE s.content = ''
  AND s.data IS NOT NULL
  AND s.data <> '{}'::jsonb;
