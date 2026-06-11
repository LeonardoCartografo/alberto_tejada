import { pool } from "../db";
import { capasService } from "./capas.service";

// Precisión de coordenadas. 6 decimales ≈ 11 cm: visualmente sin pérdida para un
// mapa de ciudad, pero recorta ~13% del payload y ayuda mucho al gzip.
const COORD_PRECISION = 6;

// Cache del FeatureCollection YA SERIALIZADO (string). Las 6 capas son read-only.
// TTL finito: las tablas presentaciones.* se editan fuera de banda → no infinito.
const FC_TTL_MS = 300_000;
const fcCache = new Map<number, { at: number; data: string }>();
const fcInflight = new Map<number, Promise<string | null>>();

// Cache de columnas por tabla (schema estático → evita el query a
// information_schema en cada request).
const colsCache = new Map<string, string>();

// BLOCKLIST de columnas PII / sensibles: el endpoint /capas/:id/geojson es
// PÚBLICO y sin auth, y auto-incluye TODAS las columnas no-geom como propiedades.
// Estas nunca deben salir a la capa pública (p. ej. lotes_intencion* tenían
// nombre+telefono expuestos). Filtrado por nombre de columna, case-insensitive.
const COLUMNAS_SENSIBLES = new Set([
  "nombre",
  "telefono",
  "agente_id",
  "client_id",
  "categoria",
]);

async function columnas(schema: string, table: string): Promise<string> {
  const key = `${schema}.${table}`;
  const cached = colsCache.get(key);
  if (cached !== undefined) return cached;
  const cols = await pool.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 AND column_name <> 'geom'
      ORDER BY ordinal_position`,
    [schema, table],
  );
  const propsCols = cols.rows
    .filter((r) => !COLUMNAS_SENSIBLES.has(r.column_name.toLowerCase()))
    .map((r) => `"${r.column_name}"`)
    .join(", ");
  colsCache.set(key, propsCols);
  return propsCols;
}

async function construir(id: number): Promise<string | null> {
  const capa = capasService.obtener(id);
  if (!capa) return null;

  const [schema, table] = capa.tabla.split(".");
  if (!schema || !table) throw new Error(`Tabla inválida: ${capa.tabla}`);

  const propsCols = await columnas(schema, table);

  // Simplificación gentil por capa (preserva topología). Tolerancias chicas,
  // 0 en lotes/puntos → calidad-first. Sólo afecta la geometría de salida.
  const geomExpr =
    capa.simplify && capa.simplify > 0
      ? `ST_SimplifyPreserveTopology(geom, ${capa.simplify})`
      : `geom`;

  // Si el blocklist dejó la capa sin columnas públicas, la lista de SELECT es
  // sólo geom (propiedades vacías) en vez de un "SELECT , geom" inválido.
  const selectCols = propsCols ? `${propsCols}, geom` : `geom`;

  // ::text → pg NO parsea el jsonb a objeto JS y Fastify NO re-serializa el
  // string (evita la doble serialización).
  const sql = `
    SELECT jsonb_build_object(
      'type', 'FeatureCollection',
      'features', COALESCE(jsonb_agg(feat), '[]'::jsonb)
    )::text AS fc
    FROM (
      SELECT jsonb_build_object(
        'type', 'Feature',
        'geometry', ST_AsGeoJSON(${geomExpr}, ${COORD_PRECISION})::jsonb,
        'properties', to_jsonb(t) - 'geom'
      ) AS feat
      FROM (SELECT ${selectCols} FROM "${schema}"."${table}") t
    ) sub
  `;
  const res = await pool.query<{ fc: string }>(sql);
  return res.rows[0]?.fc ?? null;
}

export const geojsonService = {
  // Devuelve el FeatureCollection serializado (string JSON) o null si la capa
  // no existe. Cacheado por TTL + dedup de requests concurrentes en vuelo.
  async porId(id: number): Promise<string | null> {
    const c = fcCache.get(id);
    if (c && Date.now() - c.at < FC_TTL_MS) return c.data;

    const inf = fcInflight.get(id);
    if (inf) return inf;

    const p = construir(id)
      .then((data) => {
        if (data !== null) fcCache.set(id, { at: Date.now(), data }); // no cachear null
        return data;
      })
      .finally(() => fcInflight.delete(id));
    fcInflight.set(id, p);
    return p;
  },

  // Invalida el FC cacheado de una capa (p. ej. tras insertar un punto de campo,
  // así el siguiente GET /capas/:id/geojson refleja el dato nuevo sin esperar el TTL).
  invalidar(id: number): void {
    fcCache.delete(id);
    fcInflight.delete(id);
  },
};
