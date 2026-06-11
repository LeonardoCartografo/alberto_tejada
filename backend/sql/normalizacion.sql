-- ─────────────────────────────────────────────────────────────────────────
-- Normalización del esquema `presentaciones` — modelo de lote + intención
-- por organización política (P1/P2/P3) + tabla de configuración de slots.
--
-- Fuente de verdad: presentaciones.lotes_sjl (NO se modifica ni se borra).
-- Columnas origen: id, geom, "REGISTROS", "RP", "PP", "SP", nombre, numero
--   (los 1755 lotes ya están todos dentro de Subsector C).
--
-- Mapeo de slots:  P1 ← "SP"   P2 ← "PP"   P3 ← "RP"
--
-- Idempotente: las tablas derivadas se recrean desde lotes_sjl en cada corrida;
-- la tabla de configuración se conserva (ON CONFLICT DO NOTHING).
-- ─────────────────────────────────────────────────────────────────────────

BEGIN;

-- 1. Lote normalizado: identidad + contacto + geometría ----------------------
DROP TABLE IF EXISTS presentaciones.lotes_subsector_c CASCADE;
CREATE TABLE presentaciones.lotes_subsector_c AS
SELECT id, nombre, numero AS telefono, geom
FROM presentaciones.lotes_sjl;
ALTER TABLE presentaciones.lotes_subsector_c ADD PRIMARY KEY (id);
CREATE INDEX lotes_subsector_c_geom_idx
  ON presentaciones.lotes_subsector_c USING gist (geom);

-- 2. Intención por organización política (una tabla por slot) ----------------
DROP TABLE IF EXISTS presentaciones.lotes_p1 CASCADE;
CREATE TABLE presentaciones.lotes_p1 (
  id        serial PRIMARY KEY,
  id_lote   integer NOT NULL REFERENCES presentaciones.lotes_subsector_c(id),
  intencion varchar
);
INSERT INTO presentaciones.lotes_p1 (id_lote, intencion)
SELECT id, "SP" FROM presentaciones.lotes_sjl;
CREATE INDEX lotes_p1_id_lote_idx ON presentaciones.lotes_p1 (id_lote);

DROP TABLE IF EXISTS presentaciones.lotes_p2 CASCADE;
CREATE TABLE presentaciones.lotes_p2 (
  id        serial PRIMARY KEY,
  id_lote   integer NOT NULL REFERENCES presentaciones.lotes_subsector_c(id),
  intencion varchar
);
INSERT INTO presentaciones.lotes_p2 (id_lote, intencion)
SELECT id, "PP" FROM presentaciones.lotes_sjl;
CREATE INDEX lotes_p2_id_lote_idx ON presentaciones.lotes_p2 (id_lote);

DROP TABLE IF EXISTS presentaciones.lotes_p3 CASCADE;
CREATE TABLE presentaciones.lotes_p3 (
  id        serial PRIMARY KEY,
  id_lote   integer NOT NULL REFERENCES presentaciones.lotes_subsector_c(id),
  intencion varchar
);
INSERT INTO presentaciones.lotes_p3 (id_lote, intencion)
SELECT id, "RP" FROM presentaciones.lotes_sjl;
CREATE INDEX lotes_p3_id_lote_idx ON presentaciones.lotes_p3 (id_lote);

-- 3. Vista ancha para el front (resuelve el JOIN; el backend no hace joins) ---
DROP VIEW IF EXISTS presentaciones.lotes_intencion;
CREATE VIEW presentaciones.lotes_intencion AS
SELECT l.id,
       l.nombre,
       l.telefono,
       l.geom,
       p1.intencion AS p1,
       p2.intencion AS p2,
       p3.intencion AS p3
FROM presentaciones.lotes_subsector_c l
LEFT JOIN presentaciones.lotes_p1 p1 ON p1.id_lote = l.id
LEFT JOIN presentaciones.lotes_p2 p2 ON p2.id_lote = l.id
LEFT JOIN presentaciones.lotes_p3 p3 ON p3.id_lote = l.id;

-- 4. Configuración de organizaciones políticas (slots P1/P2/P3) ---------------
CREATE TABLE IF NOT EXISTS presentaciones.organizaciones_politicas (
  slot   text PRIMARY KEY,            -- 'p1' | 'p2' | 'p3'
  nombre text NOT NULL,
  color  text,                        -- opcional (uso futuro)
  logo   text                         -- data-URL base64 (nullable)
);
INSERT INTO presentaciones.organizaciones_politicas (slot, nombre) VALUES
  ('p1', 'Somos Perú'),
  ('p2', 'Podemos Perú'),
  ('p3', 'Renovación Popular')
ON CONFLICT (slot) DO NOTHING;

COMMIT;
