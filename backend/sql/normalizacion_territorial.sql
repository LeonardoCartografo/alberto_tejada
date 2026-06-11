-- ─────────────────────────────────────────────────────────────────────────
-- Normalización territorial — deja el esquema `presentaciones` EXACTO al .ods.
--   provincia_lima     (id, distrito, poblacion, porcentaje_poblacion, geom)
--   comunas_sjl        (id, comuna, poblacion, porcentaje_poblacion, manzanas, geom)
--   comuna_10          (id, subsector, poblacion, porcentaje_poblacion, geom)
--   subsector_c        (id, poblacion, geom)
--   lotes_subsector_c  (id, nombre, telefono, geom)        ← ya normalizada
--   lotes_p1/p2/p3     (id, id_lote, intencion)            ← ya normalizadas
--
-- Renombra tablas y columnas, recalcula porcentaje_poblacion como fracción 0–1
-- (consistente con provincia_lima) y ELIMINA todo lo que no está en el spec.
-- Respaldo previo: backup_presentaciones_2026-05-29.sql
-- ─────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── provincia_lima: quitar id_provincia (fuera del spec) ───────────────────
ALTER TABLE presentaciones.provincia_lima DROP COLUMN IF EXISTS id_provincia;

-- ── comunas_sjl: normalizar nombres y limpiar extras ───────────────────────
ALTER TABLE presentaciones.comunas_sjl RENAME COLUMN "COMUNA"     TO comuna;
ALTER TABLE presentaciones.comunas_sjl RENAME COLUMN "POBLACION"  TO poblacion;
ALTER TABLE presentaciones.comunas_sjl RENAME COLUMN "MANZANAS"   TO manzanas;
ALTER TABLE presentaciones.comunas_sjl RENAME COLUMN "PORCENTAJE" TO porcentaje_poblacion;
ALTER TABLE presentaciones.comunas_sjl
  DROP COLUMN IF EXISTS "OBJECTID_1",
  DROP COLUMN IF EXISTS "VIVIENDAS",
  DROP COLUMN IF EXISTS "SUBSECTORE",
  DROP COLUMN IF EXISTS procentaje_sp;
UPDATE presentaciones.comunas_sjl
  SET porcentaje_poblacion = poblacion::numeric
    / NULLIF((SELECT SUM(poblacion) FROM presentaciones.comunas_sjl), 0);

-- ── comuna_10_sjl → comuna_10 ──────────────────────────────────────────────
ALTER TABLE presentaciones.comuna_10_sjl RENAME TO comuna_10;
ALTER TABLE presentaciones.comuna_10 RENAME COLUMN "SUBSECTOR"  TO subsector;
ALTER TABLE presentaciones.comuna_10 RENAME COLUMN "POBLACION"  TO poblacion;
ALTER TABLE presentaciones.comuna_10 RENAME COLUMN "PORCENTAJE" TO porcentaje_poblacion;
ALTER TABLE presentaciones.comuna_10
  DROP COLUMN IF EXISTS "OBJECTID_1",
  DROP COLUMN IF EXISTS "COMUNA",
  DROP COLUMN IF EXISTS procentaje_sp;
UPDATE presentaciones.comuna_10
  SET porcentaje_poblacion = poblacion::numeric
    / NULLIF((SELECT SUM(poblacion) FROM presentaciones.comuna_10), 0);

-- ── comuna_10_sjl_sub_c → subsector_c ──────────────────────────────────────
ALTER TABLE presentaciones.comuna_10_sjl_sub_c RENAME TO subsector_c;
ALTER TABLE presentaciones.subsector_c RENAME COLUMN "POBLACION" TO poblacion;
ALTER TABLE presentaciones.subsector_c
  DROP COLUMN IF EXISTS "OBJECTID_1",
  DROP COLUMN IF EXISTS "COMUNA",
  DROP COLUMN IF EXISTS "PORCENTAJE",
  DROP COLUMN IF EXISTS "SUBSECTOR",
  DROP COLUMN IF EXISTS gid;

-- ── eliminar objetos fuera del spec (datos ya viven en el modelo normalizado) ─
-- vistas legacy por partido (cuelgan de lotes_sjl) — se dropean antes que la tabla
DROP VIEW  IF EXISTS presentaciones.lotes_sjl_somos_peru;
DROP VIEW  IF EXISTS presentaciones.lotes_sjl_podemos_peru;
DROP VIEW  IF EXISTS presentaciones.lotes_sjl_renovacion_popular;
DROP TABLE IF EXISTS presentaciones.lotes_sjl_somos_peru_centroides;
DROP TABLE IF EXISTS presentaciones.lotes_sjl;

COMMIT;
