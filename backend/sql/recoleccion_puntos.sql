-- Módulo Recolección de Datos — puntos de campo (Lima).
-- DDL de referencia. En runtime lo corre initRecoleccion() al arrancar el backend
-- (el deploy no ejecuta migraciones). Idempotente, no destructivo.
--
-- Tabla base CON teléfono (PII) + vista pública SIN teléfono/nombre. La capa del
-- geovisor (id 20) apunta a la VISTA, así el GeoJSON público nunca expone el contacto.
BEGIN;

CREATE SCHEMA IF NOT EXISTS presentaciones;

CREATE TABLE IF NOT EXISTS presentaciones.recoleccion_puntos (
  id        bigserial    PRIMARY KEY,
  nombre    varchar(120) NOT NULL,
  telefono  varchar(40)  NOT NULL,
  geom      geometry(Point, 4326) NOT NULL,
  accuracy  double precision,            -- precisión del GPS en metros (opcional)
  creado_en timestamptz  NOT NULL DEFAULT now()
);

-- Fase 1: intención de voto + identidad de brigadista + idempotencia del sync.
ALTER TABLE presentaciones.recoleccion_puntos ADD COLUMN IF NOT EXISTS categoria varchar(3);   -- VDU/VBL/VFL/VDI/VIM/SR
ALTER TABLE presentaciones.recoleccion_puntos ADD COLUMN IF NOT EXISTS agente_id varchar(60);
ALTER TABLE presentaciones.recoleccion_puntos ADD COLUMN IF NOT EXISTS client_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS recoleccion_puntos_client_id_uq
  ON presentaciones.recoleccion_puntos (client_id) WHERE client_id IS NOT NULL;
-- Índice espacial para la cobertura (ST_Intersects contra los distritos/comunas).
CREATE INDEX IF NOT EXISTS recoleccion_puntos_geom_gix
  ON presentaciones.recoleccion_puntos USING gist (geom);

-- GiST en la geometría territorial del drill-down (acelera el spatial JOIN).
CREATE INDEX IF NOT EXISTS provincia_lima_geom_gix ON presentaciones.provincia_lima USING gist (geom);
CREATE INDEX IF NOT EXISTS comunas_sjl_geom_gix    ON presentaciones.comunas_sjl    USING gist (geom);
CREATE INDEX IF NOT EXISTS comuna_10_geom_gix      ON presentaciones.comuna_10      USING gist (geom);

-- Vista pública: SOLO no-sensible. NUNCA telefono, categoria (intención
-- individual = riesgo de intimidación), agente_id NI nombre; y el GPS snapeado a
-- ~300 m para no apuntar al domicilio exacto. DROP+CREATE (no REPLACE) para
-- poder cambiar columnas de forma determinística (REPLACE falla al quitar nombre).
DROP VIEW IF EXISTS presentaciones.recoleccion_puntos_pub;
CREATE VIEW presentaciones.recoleccion_puntos_pub AS
  SELECT id, creado_en, ST_SnapToGrid(geom, 0.003) AS geom
    FROM presentaciones.recoleccion_puntos;

COMMIT;
