-- ─────────────────────────────────────────────────────────────────────────
-- Galería de archivos — metadata de imágenes subidas vía API /archivos.
--
-- Los binarios viven en disco (UPLOADS_PATH, fuera del árbol del repo para
-- sobrevivir al `rsync --delete` del deploy). Esta tabla solo guarda metadata
-- y el nombre del archivo en disco (generado con crypto.randomUUID() + ext).
--
-- Idempotente: CREATE TABLE IF NOT EXISTS. No borra ni recrea datos.
-- ─────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TABLE IF NOT EXISTS presentaciones.archivos (
  id         bigserial    PRIMARY KEY,
  nombre     varchar(512) NOT NULL,           -- nombre original subido por el usuario
  archivo    text         NOT NULL UNIQUE,    -- nombre en disco: <uuid>.<ext>
  mime       text         NOT NULL,
  tamano     integer      NOT NULL,           -- bytes (imágenes ≤ 10 MB, entra en int4)
  creado_en  timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS archivos_creado_en_idx
  ON presentaciones.archivos (creado_en DESC);

COMMIT;
