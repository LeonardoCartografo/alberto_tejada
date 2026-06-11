import type { FastifyRequest, FastifyReply } from "fastify";
import { contenidoCoincide } from "../services/archivos.service";
import { logosService, LOGO_MIME_EXT } from "../services/logos.service";

function requiereConfig(reply: FastifyReply): boolean {
  if (!logosService.configurado()) {
    reply
      .code(503)
      .send({ error: "assets no configurado: falta ASSETS_API_KEY en el backend" });
    return true;
  }
  return false;
}

export const logosController = {
  async listar(req: FastifyRequest, reply: FastifyReply) {
    try {
      const logos = await logosService.listar();
      return reply.send({ total: logos.length, logos });
    } catch (e) {
      // assets caído no debe romper el panel: degradar a lista vacía.
      req.log.error(e);
      return reply.send({ total: 0, logos: [] });
    }
  },

  async subir(req: FastifyRequest, reply: FastifyReply) {
    if (requiereConfig(reply)) return;

    const data = await req.file();
    if (!data) {
      return reply
        .code(400)
        .send({ error: "no se envió archivo (multipart, campo 'file')" });
    }

    const mime = data.mimetype;
    if (!(mime in LOGO_MIME_EXT)) {
      return reply.code(415).send({
        error: `tipo no permitido: ${mime}`,
        permitidos: Object.keys(LOGO_MIME_EXT),
      });
    }

    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch {
      return reply.code(413).send({ error: "archivo demasiado grande" });
    }
    if (!contenidoCoincide(mime, buffer)) {
      return reply
        .code(415)
        .send({ error: "el contenido no coincide con el tipo declarado" });
    }

    const nombre = (data.filename ?? "logo").slice(0, 255);
    try {
      const logo = await logosService.subir({ buffer, mime, nombre });
      return reply.code(201).send(logo);
    } catch (e) {
      req.log.error(e);
      return reply
        .code(502)
        .send({ error: e instanceof Error ? e.message : "Error subiendo a assets" });
    }
  },

  async eliminar(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    if (requiereConfig(reply)) return;
    try {
      await logosService.eliminar(req.params.id);
      return reply.send({ eliminado: true, id: req.params.id });
    } catch (e) {
      req.log.error(e);
      return reply
        .code(502)
        .send({ error: e instanceof Error ? e.message : "Error borrando en assets" });
    }
  },
};
