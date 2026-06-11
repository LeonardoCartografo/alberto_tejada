import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { extname, join } from "node:path";
import { pool } from "../db";

// Directorio de binarios. Debe vivir FUERA del árbol del repo o estar excluido
// del `rsync --delete` del deploy; si no, cada deploy borra lo subido.
export const UPLOADS_DIR =
  process.env.UPLOADS_PATH ?? "/srv/cartografia-electoral/uploads";

// Imágenes permitidas: mime → extensión en disco.
export const MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
};

export type Archivo = {
  id: string; // bigserial → pg lo devuelve como string
  nombre: string; // nombre original
  archivo: string; // nombre en disco (<uuid>.<ext>)
  mime: string;
  tamano: number; // bytes (columna integer)
  creado_en: string;
};

// Valida que el contenido real del archivo coincida con el mime declarado por
// el cliente (que es spoofeable). Chequea magic bytes; SVG es texto.
export function contenidoCoincide(mime: string, buf: Buffer): boolean {
  switch (mime) {
    case "image/png":
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    case "image/jpeg":
      return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case "image/gif":
      return buf.length >= 6 && buf.toString("ascii", 0, 4) === "GIF8";
    case "image/webp":
      return (
        buf.length >= 12 &&
        buf.toString("ascii", 0, 4) === "RIFF" &&
        buf.toString("ascii", 8, 12) === "WEBP"
      );
    case "image/svg+xml": {
      const head = buf.toString("utf8", 0, 256).trimStart().toLowerCase();
      return head.startsWith("<?xml") || head.includes("<svg");
    }
    default:
      return false;
  }
}

export const archivosService = {
  async listar(): Promise<Archivo[]> {
    const res = await pool.query<Archivo>(
      `SELECT id, nombre, archivo, mime, tamano, creado_en
         FROM presentaciones.archivos
        ORDER BY creado_en DESC`,
    );
    return res.rows;
  },

  async obtener(id: string): Promise<Archivo | null> {
    const res = await pool.query<Archivo>(
      `SELECT id, nombre, archivo, mime, tamano, creado_en
         FROM presentaciones.archivos
        WHERE id = $1`,
      [id],
    );
    return res.rows[0] ?? null;
  },

  // Escribe el binario en disco y registra la metadata. El nombre en disco se
  // genera con UUID para evitar colisiones y path traversal del nombre original.
  async crear(params: {
    nombre: string;
    mime: string;
    buffer: Buffer;
  }): Promise<Archivo> {
    const ext = MIME_EXT[params.mime] ?? extname(params.nombre) ?? "";
    const archivo = `${randomUUID()}${ext}`;

    await mkdir(UPLOADS_DIR, { recursive: true });
    await writeFile(join(UPLOADS_DIR, archivo), params.buffer);

    try {
      const res = await pool.query<Archivo>(
        `INSERT INTO presentaciones.archivos (nombre, archivo, mime, tamano)
         VALUES ($1, $2, $3, $4)
         RETURNING id, nombre, archivo, mime, tamano, creado_en`,
        [params.nombre, archivo, params.mime, params.buffer.length],
      );
      return res.rows[0]!;
    } catch (e) {
      // Si falla el INSERT, no dejar el binario huérfano en disco.
      await unlink(join(UPLOADS_DIR, archivo)).catch(() => {});
      throw e;
    }
  },

  // Borra metadata + binario. Devuelve el registro borrado (o null si no existía).
  async eliminar(id: string): Promise<Archivo | null> {
    const res = await pool.query<Archivo>(
      `DELETE FROM presentaciones.archivos
        WHERE id = $1
        RETURNING id, nombre, archivo, mime, tamano, creado_en`,
      [id],
    );
    const row = res.rows[0];
    if (!row) return null;
    await unlink(join(UPLOADS_DIR, row.archivo)).catch(() => {});
    return row;
  },
};
