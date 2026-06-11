import type { FastifyRequest, FastifyReply } from "fastify";
import { contenidoCoincide } from "../services/archivos.service";
import { galeriaService, LOGO_MIME_EXT } from "../services/galeria.service";

function requiereAssets(reply: FastifyReply): boolean {
  if (!galeriaService.configurado()) {
    reply
      .code(503)
      .send({ error: "assets no configurado: falta ASSETS_API_KEY en el backend" });
    return true;
  }
  return false;
}

function nombreValido(n: unknown): n is string {
  return typeof n === "string" && n.trim().length >= 1 && n.trim().length <= 80;
}

function idNum(s: string): number | null {
  return /^\d+$/.test(s) ? Number(s) : null;
}

export const galeriaController = {
  // ── carpetas ──────────────────────────────────────────────────────────────
  async listarCarpetas(req: FastifyRequest, reply: FastifyReply) {
    try {
      const carpetas = await galeriaService.carpetas();
      return reply.send({ total: carpetas.length, carpetas });
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: "no se pudieron cargar las carpetas" });
    }
  },

  async crearCarpeta(
    req: FastifyRequest<{ Body: { nombre?: string } }>,
    reply: FastifyReply,
  ) {
    const nombre = req.body?.nombre;
    if (!nombreValido(nombre))
      return reply.code(400).send({ error: "nombre inválido (1-80 caracteres)" });
    try {
      return reply.code(201).send(await galeriaService.crearCarpeta(nombre.trim()));
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: "no se pudo crear la carpeta" });
    }
  },

  async renombrarCarpeta(
    req: FastifyRequest<{ Params: { id: string }; Body: { nombre?: string } }>,
    reply: FastifyReply,
  ) {
    const id = idNum(req.params.id);
    if (id === null) return reply.code(400).send({ error: "id inválido" });
    const nombre = req.body?.nombre;
    if (!nombreValido(nombre))
      return reply.code(400).send({ error: "nombre inválido (1-80 caracteres)" });
    try {
      const c = await galeriaService.renombrarCarpeta(id, nombre.trim());
      if (!c) return reply.code(404).send({ error: "carpeta no encontrada" });
      return reply.send(c);
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: "no se pudo renombrar" });
    }
  },

  async eliminarCarpeta(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    const id = idNum(req.params.id);
    if (id === null) return reply.code(400).send({ error: "id inválido" });
    try {
      const ok = await galeriaService.eliminarCarpeta(id);
      if (!ok) return reply.code(404).send({ error: "carpeta no encontrada" });
      return reply.send({ eliminada: true, id });
    } catch (e) {
      req.log.error(e);
      return reply.code(502).send({ error: "no se pudo eliminar" });
    }
  },

  // ── fotos ─────────────────────────────────────────────────────────────────
  async listarFotos(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    const id = idNum(req.params.id);
    if (id === null) return reply.code(400).send({ error: "id inválido" });
    try {
      return reply.send({ fotos: await galeriaService.fotos(id) });
    } catch (e) {
      req.log.error(e);
      return reply.send({ fotos: [] }); // assets caído → vacío, no rompe el modal
    }
  },

  async subirFoto(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    if (requiereAssets(reply)) return;
    const id = idNum(req.params.id);
    if (id === null) return reply.code(400).send({ error: "id inválido" });
    if (!(await galeriaService.existeCarpeta(id)))
      return reply.code(404).send({ error: "carpeta no encontrada" });

    const data = await req.file();
    if (!data)
      return reply.code(400).send({ error: "no se envió archivo (campo 'file')" });
    const mime = data.mimetype;
    if (!(mime in LOGO_MIME_EXT))
      return reply.code(415).send({
        error: `tipo no permitido: ${mime}`,
        permitidos: Object.keys(LOGO_MIME_EXT),
      });

    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch {
      return reply.code(413).send({ error: "archivo demasiado grande" });
    }
    if (!contenidoCoincide(mime, buffer))
      return reply
        .code(415)
        .send({ error: "el contenido no coincide con el tipo declarado" });

    const nombre = (data.filename ?? "imagen").slice(0, 255);
    try {
      return reply.code(201).send(await galeriaService.subirFoto(id, { buffer, mime, nombre }));
    } catch (e) {
      req.log.error(e);
      return reply
        .code(502)
        .send({ error: e instanceof Error ? e.message : "Error subiendo a assets" });
    }
  },

  async eliminarFoto(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    if (requiereAssets(reply)) return;
    try {
      await galeriaService.eliminarFoto(req.params.id);
      return reply.send({ eliminada: true, id: req.params.id });
    } catch (e) {
      req.log.error(e);
      return reply.code(502).send({ error: "no se pudo eliminar la foto" });
    }
  },
};
