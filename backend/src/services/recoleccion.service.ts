import { pool } from "../db";
import { geojsonService } from "./geojson.service";

// Capa pública (vista anonimizada) que el geovisor consume vía GET /capas/20/geojson.
export const RECOLECCION_CAPA_ID = 20;

// Categorías de intención de voto (reusa el set de puerta-a-puerta / HEATMAPS).
export const CATEGORIAS = ["VDU", "VBL", "VFL", "VDI", "VIM", "SR"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

// Bounding box de Lima Metropolitana (con margen). Descarta puntos fuera.
const LIMA_BBOX = { latMin: -12.6, latMax: -11.4, lngMin: -77.4, lngMax: -76.4 };

export function dentroDeLima(lat: number, lng: number): boolean {
  return (
    lat >= LIMA_BBOX.latMin &&
    lat <= LIMA_BBOX.latMax &&
    lng >= LIMA_BBOX.lngMin &&
    lng <= LIMA_BBOX.lngMax
  );
}

// Grilla de anonimización de la capa PÚBLICA (~300 m): el nombre y la ubicación
// exacta nunca salen sin auth (la vista pública no expone nombre y snapea el GPS).
const GRID_PUB_DEG = 0.003;

// DDL idempotente al boot (el deploy no corre migraciones). Aditivo.
export async function initRecoleccion(): Promise<void> {
  await pool.query(`CREATE SCHEMA IF NOT EXISTS presentaciones`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS presentaciones.recoleccion_puntos (
      id        bigserial    PRIMARY KEY,
      nombre    varchar(120) NOT NULL,
      telefono  varchar(40)  NOT NULL,
      geom      geometry(Point, 4326) NOT NULL,
      accuracy  double precision,
      creado_en timestamptz  NOT NULL DEFAULT now()
    )`);
  await pool.query(`ALTER TABLE presentaciones.recoleccion_puntos ADD COLUMN IF NOT EXISTS categoria varchar(3)`);
  await pool.query(`ALTER TABLE presentaciones.recoleccion_puntos ADD COLUMN IF NOT EXISTS agente_id varchar(60)`);
  await pool.query(`ALTER TABLE presentaciones.recoleccion_puntos ADD COLUMN IF NOT EXISTS client_id uuid`);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS recoleccion_puntos_client_id_uq
      ON presentaciones.recoleccion_puntos (client_id) WHERE client_id IS NOT NULL`);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS recoleccion_puntos_geom_gix
      ON presentaciones.recoleccion_puntos USING gist (geom)`);
  // GiST en la geometría territorial: acelera el spatial JOIN del drill-down.
  await pool.query(`CREATE INDEX IF NOT EXISTS provincia_lima_geom_gix ON presentaciones.provincia_lima USING gist (geom)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS comunas_sjl_geom_gix    ON presentaciones.comunas_sjl    USING gist (geom)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS comuna_10_geom_gix      ON presentaciones.comuna_10      USING gist (geom)`).catch(() => {});
  // Vista pública: SIN nombre/telefono/categoria/agente_id, GPS snapeado a ~300 m.
  // DROP+CREATE (no REPLACE) para poder cambiar columnas de forma determinística.
  await pool.query(`DROP VIEW IF EXISTS presentaciones.recoleccion_puntos_pub`);
  await pool.query(`
    CREATE VIEW presentaciones.recoleccion_puntos_pub AS
      SELECT id, creado_en, ST_SnapToGrid(geom, ${GRID_PUB_DEG}) AS geom
        FROM presentaciones.recoleccion_puntos`);
}

export type NuevoPunto = {
  nombre: string;
  telefono: string;
  lat: number;
  lng: number;
  accuracy?: number | null;
  categoria?: Categoria | null;
  clientId?: string | null;
  agenteId?: string | null;
};

export type CoberturaUnidad = {
  unidad: string;
  poblacion: number | null;
  contactos: number;
  alcance_pct: number | null;
  fuente_padron: string;
};

export type Stats = {
  total: number;
  hoy: number;
  porCategoria: Record<string, number>;
  votosDuros: number;
};

// Drill-down territorial de Lima (SJL-céntrico). tabla/columnas = config del
// servidor; los niveles inferiores SON el conjunto de hijos (no hay filtro por
// parent): comunas_sjl = comunas de SJL; comuna_10 = subsectores de la Comuna 10.
// Solo SJL (distrito) y la Comuna 10 son drilleables (hijoExpr condicional).
type NivelDrill = {
  tabla: string;
  keyCol: string;
  nombreExpr: string;
  codeExpr: string;
  hijoExpr: string;
  simplify: number;
};
const NIVELES_DRILL: Record<string, NivelDrill> = {
  distrito: {
    tabla: "presentaciones.provincia_lima",
    keyCol: "distrito",
    nombreExpr: "initcap(t.distrito)",
    codeExpr: "t.distrito",
    hijoExpr: "CASE WHEN t.distrito = 'SAN JUAN DE LURIGANCHO' THEN 'comuna' ELSE NULL END",
    simplify: 0.00002,
  },
  comuna: {
    tabla: "presentaciones.comunas_sjl",
    keyCol: "comuna",
    nombreExpr: "'Comuna ' || t.comuna",
    codeExpr: "t.comuna::text",
    hijoExpr: "CASE WHEN t.comuna = 10 THEN 'subsector' ELSE NULL END",
    simplify: 0.00001,
  },
  subsector: {
    tabla: "presentaciones.comuna_10",
    keyCol: "subsector",
    nombreExpr: "'Subsector ' || t.subsector",
    codeExpr: "t.subsector",
    hijoExpr: "NULL::text",
    simplify: 0,
  },
};

const CACHE_MS = 8000;
let cacheCob: { at: number; data: CoberturaUnidad[] } | null = null;
let cacheStats: { at: number; data: Stats } | null = null;
const cacheTerr = new Map<string, { at: number; data: string }>();

export const recoleccionService = {
  async crear(p: NuevoPunto): Promise<{ id: number | null; duplicado: boolean }> {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO presentaciones.recoleccion_puntos
         (nombre, telefono, geom, accuracy, categoria, agente_id, client_id)
       VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326), $5, $6, $7, $8)
       ON CONFLICT (client_id) WHERE client_id IS NOT NULL DO NOTHING
       RETURNING id`,
      [p.nombre, p.telefono, p.lng, p.lat, p.accuracy ?? null, p.categoria ?? null, p.agenteId ?? null, p.clientId ?? null],
    );
    const row = rows[0];
    if (!row) return { id: null, duplicado: true };
    geojsonService.invalidar(RECOLECCION_CAPA_ID);
    cacheCob = null;
    cacheStats = null;
    cacheTerr.clear();
    return { id: Number(row.id), duplicado: false };
  },

  // Cobertura agregada por distrito de Lima (ST_Intersects). Denominador: población distrital.
  async cobertura(): Promise<CoberturaUnidad[]> {
    if (cacheCob && Date.now() - cacheCob.at < CACHE_MS) return cacheCob.data;
    const { rows } = await pool.query<{ unidad: string; poblacion: string | null; contactos: string }>(
      `SELECT initcap(t.distrito) AS unidad,
              t.poblacion::text    AS poblacion,
              count(p.id)::int     AS contactos
         FROM presentaciones.provincia_lima t
         LEFT JOIN presentaciones.recoleccion_puntos p ON ST_Intersects(t.geom, p.geom)
        GROUP BY t.distrito, t.poblacion
        ORDER BY t.distrito`,
    );
    const data: CoberturaUnidad[] = rows.map((r) => {
      const poblacion = r.poblacion != null ? Number(r.poblacion) : null;
      const contactos = Number(r.contactos);
      const alcance_pct =
        poblacion && poblacion > 0 ? Math.round((contactos / poblacion) * 10000) / 100 : null;
      return { unidad: r.unidad, poblacion, contactos, alcance_pct, fuente_padron: "poblacion-distrital" };
    });
    cacheCob = { at: Date.now(), data };
    return data;
  },

  async stats(): Promise<Stats> {
    if (cacheStats && Date.now() - cacheStats.at < CACHE_MS) return cacheStats.data;
    const tot = await pool.query<{ total: string; hoy: string }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (
                WHERE creado_en >= date_trunc('day', now() AT TIME ZONE 'America/Lima')
                                   AT TIME ZONE 'America/Lima'
              )::int AS hoy
         FROM presentaciones.recoleccion_puntos`,
    );
    const cat = await pool.query<{ categoria: string | null; n: string }>(
      `SELECT categoria, count(*)::int AS n FROM presentaciones.recoleccion_puntos GROUP BY categoria`,
    );
    const porCategoria: Record<string, number> = {};
    for (const c of CATEGORIAS) porCategoria[c] = 0;
    for (const r of cat.rows) if (r.categoria && r.categoria in porCategoria) porCategoria[r.categoria] = Number(r.n);
    const data: Stats = {
      total: Number(tot.rows[0]?.total ?? 0),
      hoy: Number(tot.rows[0]?.hoy ?? 0),
      porCategoria,
      votosDuros: porCategoria.VDU ?? 0,
    };
    cacheStats = { at: Date.now(), data };
    return data;
  },

  // Drill-down: GeoJSON de las unidades del nivel + cobertura por unidad. Los
  // niveles inferiores ya son el conjunto de hijos (no hay filtro por parent).
  async territorio(nivel: string): Promise<string | null> {
    const cfg = NIVELES_DRILL[nivel];
    if (!cfg) return null;
    const c = cacheTerr.get(nivel);
    if (c && Date.now() - c.at < CACHE_MS) return c.data;
    const geomExpr =
      cfg.simplify > 0 ? `ST_SimplifyPreserveTopology(t.geom, ${cfg.simplify})` : `t.geom`;
    const sql = `
      WITH u AS (
        SELECT ${cfg.nombreExpr} AS nombre,
               ${cfg.codeExpr}   AS code,
               t.poblacion,
               ${geomExpr}       AS geom,
               count(p.id)::int  AS contactos,
               ${cfg.hijoExpr}   AS hijo
          FROM ${cfg.tabla} t
          LEFT JOIN presentaciones.recoleccion_puntos p ON ST_Intersects(t.geom, p.geom)
         GROUP BY t."${cfg.keyCol}", t.poblacion, t.geom
      )
      SELECT jsonb_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE(jsonb_agg(
          jsonb_build_object(
            'type', 'Feature',
            'geometry', ST_AsGeoJSON(geom, 6)::jsonb,
            'properties', jsonb_build_object(
              'nivel', '${nivel}',
              'nombre', nombre,
              'code', code,
              'poblacion', poblacion,
              'contactos', contactos,
              'alcance_pct', round((contactos * 100.0 / NULLIF(poblacion, 0))::numeric, 2),
              'hijo', hijo
            )
          )
        ), '[]'::jsonb)
      )::text AS fc
      FROM u`;
    const res = await pool.query<{ fc: string }>(sql);
    const data = res.rows[0]?.fc ?? null;
    if (data) cacheTerr.set(nivel, { at: Date.now(), data });
    return data;
  },
};
