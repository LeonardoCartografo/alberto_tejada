import type { FastifyRequest, FastifyReply } from "fastify";
import { capasService } from "../services/capas.service";
import { geojsonService } from "../services/geojson.service";

export const capasController = {
  async listar(_req: FastifyRequest, reply: FastifyReply) {
    const capas = capasService.listar();
    return reply.send({ total: capas.length, capas });
  },

  async obtener(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    const id = Number(req.params.id);
    const capa = capasService.obtener(id);
    if (!capa) return reply.code(404).send({ error: "Capa no encontrada" });
    return reply.send(capa);
  },

  async geojson(
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) {
    const id = Number(req.params.id);
    try {
      const fc = await geojsonService.porId(id);
      if (!fc) return reply.code(404).send({ error: "Capa no encontrada" });
      // Data casi-estática: cache en browser/CDN + revalidación en background.
      // `fc` ya es un string JSON → se manda tal cual (Fastify no re-serializa).
      reply
        .header("Cache-Control", "public, max-age=300, stale-while-revalidate=86400")
        .type("application/json")
        .send(fc);
    } catch (e) {
      req.log.error(e);
      return reply
        .code(500)
        .send({ error: e instanceof Error ? e.message : "Error" });
    }
  },
};
