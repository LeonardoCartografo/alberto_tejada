-- ─────────────────────────────────────────────────────────────────────────
-- Centroides de lotes — un punto por lote del Subsector C.
--   lotes_subsector_c_centroides (id, id_lote, geom POINT 4326)
--
-- Geometría: ST_PointOnSurface → punto garantizado DENTRO del polígono
-- (ST_Centroid dejaba 4 puntos fuera en lotes irregulares). ST_MakeValid +
-- ST_CollectionExtract(...,3) sanean la única geom inválida (auto-intersección)
-- y aseguran que se opere sobre una superficie poligonal.
-- Relación 1:1 con lotes_subsector_c (FK + UNIQUE en id_lote).
-- ─────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TABLE presentaciones.lotes_subsector_c_centroides (
  id      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_lote integer NOT NULL UNIQUE
            REFERENCES presentaciones.lotes_subsector_c(id),
  geom    geometry(Point, 4326) NOT NULL
);

-- un punto representativo por lote, dentro del polígono y saneando la geom inválida
INSERT INTO presentaciones.lotes_subsector_c_centroides (id_lote, geom)
SELECT id,
       ST_PointOnSurface(ST_CollectionExtract(ST_MakeValid(geom), 3))
FROM   presentaciones.lotes_subsector_c;

CREATE INDEX ix_lotes_centroides_geom
  ON presentaciones.lotes_subsector_c_centroides USING GIST (geom);

COMMIT;
