import { pool } from "../db";
import { assets, assetsConfigurado } from "../lib/assets";

// Gestor de galería: carpetas (en la DB del geovisor) + fotos (en goberna-assets,
// category=logo, taggeadas con la carpeta). Pensado para los logos de partidos
// pero sirve de banco de imágenes general. El slot guarda el public_url.
const CATEGORY = "logo" as const;
const ENTITY_TYPE = "partido" as const;
const folderTag = (id: number | string) => `carpeta:${id}`;

export const LOGO_MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/svg+xml": ".svg",
  "image/webp": ".webp",
};

export type Carpeta = { id: number; nombre: string; fotos: number };
export type Foto = { id: string; url: string; nombre: string };

// slug seguro para entity_id ([A-Za-z0-9_-]); fallback 'img'.
function slug(nombre: string): string {
  const s = nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return s || "img";
}

// DDL idempotente al boot (el deploy no corre migraciones). Seedea 2 carpetas.
export async function initGaleria(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS presentaciones.galeria_carpetas (
      id        bigserial   PRIMARY KEY,
      nombre    varchar(80) NOT NULL,
      creado_en timestamptz NOT NULL DEFAULT now()
    )`);
  const { rows } = await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM presentaciones.galeria_carpetas`,
  );
  if ((rows[0]?.n ?? 0) === 0) {
    await pool.query(
      `INSERT INTO presentaciones.galeria_carpetas (nombre) VALUES ('Partidos'), ('General')`,
    );
  }
}

async function contarFotos(carpetaId: number): Promise<number> {
  if (!assetsConfigurado()) return 0;
  try {
    const { total } = await assets.listAssets({ tags: [folderTag(carpetaId)], limit: 1 });
    return total;
  } catch {
    return 0;
  }
}

export const galeriaService = {
  configurado: assetsConfigurado,

  async carpetas(): Promise<Carpeta[]> {
    const { rows } = await pool.query<{ id: string; nombre: string }>(
      `SELECT id, nombre FROM presentaciones.galeria_carpetas ORDER BY id`,
    );
    return Promise.all(
      rows.map(async (r) => ({
        id: Number(r.id),
        nombre: r.nombre,
        fotos: await contarFotos(Number(r.id)),
      })),
    );
  },

  async crearCarpeta(nombre: string): Promise<Carpeta> {
    const { rows } = await pool.query<{ id: string; nombre: string }>(
      `INSERT INTO presentaciones.galeria_carpetas (nombre) VALUES ($1)
       RETURNING id, nombre`,
      [nombre.slice(0, 80)],
    );
    return { id: Number(rows[0]!.id), nombre: rows[0]!.nombre, fotos: 0 };
  },

  async renombrarCarpeta(id: number, nombre: string): Promise<Carpeta | null> {
    const { rows } = await pool.query<{ id: string; nombre: string }>(
      `UPDATE presentaciones.galeria_carpetas SET nombre = $2 WHERE id = $1
       RETURNING id, nombre`,
      [id, nombre.slice(0, 80)],
    );
    const r = rows[0];
    if (!r) return null;
    return { id: Number(r.id), nombre: r.nombre, fotos: await contarFotos(Number(r.id)) };
  },

  // Borra la carpeta y todas sus fotos en assets.
  async eliminarCarpeta(id: number): Promise<boolean> {
    if (assetsConfigurado()) {
      const { items } = await assets.listAssets({ tags: [folderTag(id)], limit: 200 });
      await Promise.allSettled(items.map((a) => assets.deleteAsset(a.id)));
    }
    const res = await pool.query(
      `DELETE FROM presentaciones.galeria_carpetas WHERE id = $1`,
      [id],
    );
    return (res.rowCount ?? 0) > 0;
  },

  async existeCarpeta(id: number): Promise<boolean> {
    const { rows } = await pool.query<{ ok: boolean }>(
      `SELECT true AS ok FROM presentaciones.galeria_carpetas WHERE id = $1`,
      [id],
    );
    return rows.length > 0;
  },

  async fotos(carpetaId: number): Promise<Foto[]> {
    if (!assetsConfigurado()) return [];
    const { items } = await assets.listAssets({
      tags: [folderTag(carpetaId)],
      category: CATEGORY,
      limit: 200,
    });
    return items.map((a) => ({
      id: a.id,
      url: a.public_url,
      nombre: a.alt_text ?? "imagen",
    }));
  },

  async subirFoto(
    carpetaId: number,
    params: { buffer: Buffer; mime: string; nombre: string },
  ): Promise<Foto> {
    const created = await assets.uploadAsset({
      file: new Blob([new Uint8Array(params.buffer)], { type: params.mime }),
      filename: params.nombre,
      entityType: ENTITY_TYPE,
      entityId: slug(params.nombre),
      category: CATEGORY,
      altText: params.nombre.slice(0, 255),
      tags: [folderTag(carpetaId)],
    });
    return { id: created.id, url: created.public_url, nombre: params.nombre };
  },

  async eliminarFoto(id: string): Promise<void> {
    await assets.deleteAsset(id);
  },
};
