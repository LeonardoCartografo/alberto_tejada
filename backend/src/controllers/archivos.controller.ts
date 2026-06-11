import type { FastifyRequest, FastifyReply } from "fastify";
import {
  archivosService,
  contenidoCoincide,
  MIME_EXT,
  type Archivo,
} from "../services/archivos.service";

// Agrega la URL de descarga (servida por @fastify/static en /archivos/files/).
function conUrl(a: Archivo) {
  return { ...a, url: `/archivos/files/${a.archivo}` };
}

export const archivosController = {
  async listar(_req: FastifyRequest, reply: FastifyReply) {
    const archivos = await archivosService.listar();
    return reply.send({ total: archivos.length, archivos: archivos.map(conUrl) });
  },

  async obtener(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    if (!/^\d+$/.test(req.params.id))
      return reply.code(400).send({ error: "id inválido" });
    const archivo = await archivosService.obtener(req.params.id);
    if (!archivo) return reply.code(404).send({ error: "archivo no encontrado" });
    return reply.send(conUrl(archivo));
  },

  async subir(req: FastifyRequest, reply: FastifyReply) {
    const data = await req.file();
    if (!data) {
      return reply
        .code(400)
        .send({ error: "no se envió archivo (use multipart, campo 'file')" });
    }

    const mime = data.mimetype;
    if (!(mime in MIME_EXT)) {
      return reply.code(415).send({
        error: `tipo no permitido: ${mime}`,
        permitidos: Object.keys(MIME_EXT),
      });
    }

    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch {
      // Supera el límite de tamaño configurado en el plugin multipart.
      return reply.code(413).send({ error: "archivo demasiado grande" });
    }

    // El mime del cliente es spoofeable: validar el contenido real.
    if (!contenidoCoincide(mime, buffer)) {
      return reply
        .code(415)
        .send({ error: `el contenido no coincide con el tipo declarado (${mime})` });
    }

    // filename puede venir undefined (part sin header filename); acotar largo.
    const nombre = (data.filename ?? "sin-nombre").slice(0, 255);

    try {
      const archivo = await archivosService.crear({
        nombre,
        mime,
        buffer,
      });
      return reply.code(201).send(conUrl(archivo));
    } catch (e) {
      req.log.error(e);
      return reply
        .code(500)
        .send({ error: e instanceof Error ? e.message : "Error" });
    }
  },

  async eliminar(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    if (!/^\d+$/.test(req.params.id))
      return reply.code(400).send({ error: "id inválido" });
    try {
      const archivo = await archivosService.eliminar(req.params.id);
      if (!archivo)
        return reply.code(404).send({ error: "archivo no encontrado" });
      return reply.send({ eliminado: true, id: archivo.id });
    } catch (e) {
      req.log.error(e);
      return reply
        .code(500)
        .send({ error: e instanceof Error ? e.message : "Error" });
    }
  },
};
