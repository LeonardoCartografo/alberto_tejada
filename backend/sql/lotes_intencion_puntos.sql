-- ─────────────────────────────────────────────────────────────────────────
-- Vista ancha de PUNTOS: identidad del lote + centroide + intención por slot.
--   lotes_intencion_puntos (id, nombre, telefono, geom POINT 4326, p1, p2, p3)
-- Calcada de presentaciones.lotes_intencion, pero con el geom de la tabla de
-- centroides (un punto representativo por lote, dentro del polígono).
-- ─────────────────────────────────────────────────────────────────────────

CREATE VIEW presentaciones.lotes_intencion_puntos AS
SELECT l.id,
       l.nombre,
       l.telefono,
       c.geom,                                -- PUNTO (centroide ST_PointOnSurface)
       p1.intencion AS p1,
       p2.intencion AS p2,
       p3.intencion AS p3
FROM   presentaciones.lotes_subsector_c l
  JOIN presentaciones.lotes_subsector_c_centroides c ON c.id_lote = l.id
  LEFT JOIN presentaciones.lotes_p1 p1 ON p1.id_lote = l.id
  LEFT JOIN presentaciones.lotes_p2 p2 ON p2.id_lote = l.id
  LEFT JOIN presentaciones.lotes_p3 p3 ON p3.id_lote = l.id;
