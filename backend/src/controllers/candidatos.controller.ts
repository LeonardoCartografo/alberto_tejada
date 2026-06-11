import type { FastifyRequest, FastifyReply } from "fastify";
import { contenidoCoincide } from "../services/archivos.service";
import { candidatosService, CANDIDATO_MIME_EXT } from "../services/candidatos.service";

function requiereConfig(reply: FastifyReply): boolean {
  if (!candidatosService.configurado()) {
    reply.code(503).send({ error: "assets no configurado: falta ASSETS_API_KEY" });
    return true;
  }
  return false;
}

export const candidatosController = {
  async obtener(_req: FastifyRequest, reply: FastifyReply) {
    try {
      const foto = await candidatosService.obtener();
      return reply.send({ foto: foto ?? null });
    } catch (e) {
      return reply.send({ foto: null });
    }
  },

  async subir(req: FastifyRequest, reply: FastifyReply) {
    if (requiereConfig(reply)) return;

    const data = await req.file();
    if (!data) return reply.code(400).send({ error: "campo 'file' requerido (multipart)" });

    const mime = data.mimetype;
    if (!(mime in CANDIDATO_MIME_EXT)) {
      return reply.code(415).send({
        error: `tipo no permitido: ${mime}`,
        permitidos: Object.keys(CANDIDATO_MIME_EXT),
      });
    }

    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch {
      return reply.code(413).send({ error: "archivo demasiado grande" });
    }

    if (!contenidoCoincide(mime, buffer)) {
      return reply.code(415).send({ error: "el contenido no coincide con el tipo declarado" });
    }

    try {
      const foto = await candidatosService.subir({
        buffer,
        mime,
        nombre: (data.filename ?? "foto").slice(0, 255),
      });
      return reply.code(201).send(foto);
    } catch (e) {
      req.log.error(e);
      return reply.code(502).send({ error: e instanceof Error ? e.message : "Error subiendo foto" });
    }
  },
};
