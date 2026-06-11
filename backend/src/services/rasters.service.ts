import { assets, assetsConfigurado } from "../lib/assets";

// Heatmaps del geovisor. Viven en assets.goberna.us: el PNG en /files/ (público,
// CORS, cache, storage separado del deploy) y los bounds en el `metadata` del
// asset. El frontend pide GET /rasters → [{cat, url, bounds}] y baja el PNG
// directo del CDN de assets. Acá no se guarda ningún binario en el geovisor.
const TAG = "heatmap";
const CACHE_TTL_MS = 60_000;

export type Bounds = [[number, number], [number, number]];

// Formato LatLngBounds de Leaflet: [[south, west], [north, east]].
export function boundsValido(b: unknown): b is Bounds {
  if (!Array.isArray(b) || b.length !== 2) return false;
  const [a, c] = b;
  if (!Array.isArray(a) || a.length !== 2 || !Array.isArray(c) || c.length !== 2)
    return false;
  return [...a, ...c].every((n) => typeof n === "number" && Number.isFinite(n));
}

export type RasterInfo = {
  cat: string;
  url: string; // public_url del asset (CDN)
  bounds: Bounds;
};

let cache: { at: number; data: RasterInfo[] } | null = null;
let inFlight: Promise<RasterInfo[]> | null = null;

export const rastersService = {
  configurado: assetsConfigurado,

  async listar(force = false): Promise<RasterInfo[]> {
    if (!assetsConfigurado()) return [];
    if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.data;
    // dedup in-flight: requests concurrentes con cache frío comparten un solo fetch.
    if (inFlight) return inFlight;
    inFlight = fetchAll().finally(() => {
      inFlight = null;
    });
    return inFlight;
  },

  // Sube/actualiza el heatmap de una categoría. Upload-then-delete: sube el nuevo
  // y recién después borra los anteriores de esa cat. Si el upload falla, el
  // heatmap viejo sigue intacto (peor caso: duplicado transitorio, no pérdida).
  async guardar(cat: string, buffer: Buffer, bounds: Bounds): Promise<RasterInfo> {
    const { items: previos } = await assets.listAssets({ tags: [TAG, cat] });
    const created = await assets.uploadAsset({
      file: new Blob([new Uint8Array(buffer)], { type: "image/png" }),
      filename: `heatmap_sp_${cat}.png`,
      entityType: "global",
      category: "mapa",
      tags: [TAG, cat],
      metadata: { cat, bounds },
    });
    // borrar los anteriores (no el recién creado) — errores acá no son fatales.
    await Promise.allSettled(previos.map((a) => assets.deleteAsset(a.id)));
    cache = null;
    return { cat, url: created.public_url, bounds };
  },

  async eliminar(cat: string): Promise<boolean> {
    const { items } = await assets.listAssets({ tags: [TAG, cat] });
    await Promise.all(items.map((a) => assets.deleteAsset(a.id)));
    cache = null;
    return items.length > 0;
  },
};

// Lista los heatmaps desde assets. El listado ya incluye el metadata (bounds),
// así que un solo request basta (sin N+1).
async function fetchAll(): Promise<RasterInfo[]> {
  const { items } = await assets.listAssets({ tags: [TAG], limit: 200 });
  const out: RasterInfo[] = [];
  for (const it of items) {
    const meta = it.metadata ?? {};
    const cat = typeof meta.cat === "string" ? meta.cat : null;
    const bounds = meta.bounds;
    if (cat && boundsValido(bounds)) {
      out.push({ cat, url: it.public_url, bounds });
    }
  }
  cache = { at: Date.now(), data: out };
  return out;
}
