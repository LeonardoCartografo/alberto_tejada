import type { FastifyRequest, FastifyReply } from "fastify";
import {
  organizacionesService,
  type OrganizacionUpdate,
} from "../services/organizaciones.service";

const SLOTS = ["p1", "p2", "p3"];

export const organizacionesController = {
  async listar(_req: FastifyRequest, reply: FastifyReply) {
    const organizaciones = await organizacionesService.listar();
    return reply.send({ total: organizaciones.length, organizaciones });
  },

  async actualizar(
    req: FastifyRequest<{ Params: { slot: string }; Body: OrganizacionUpdate }>,
    reply: FastifyReply,
  ) {
    const { slot } = req.params;
    if (!SLOTS.includes(slot)) {
      return reply.code(400).send({ error: "slot inválido (use p1, p2 o p3)" });
    }
    try {
      const org = await organizacionesService.actualizar(slot, req.body ?? {});
      if (!org) return reply.code(404).send({ error: "slot no encontrado" });
      return reply.send(org);
    } catch (e) {
      req.log.error(e);
      return reply
        .code(500)
        .send({ error: e instanceof Error ? e.message : "Error" });
    }
  },
};
