import type { FastifyInstance } from "fastify";
import { organizacionesController } from "../controllers/organizaciones.controller";

export async function organizacionesRoutes(app: FastifyInstance) {
  app.get("/", organizacionesController.listar);
  app.put("/:slot", organizacionesController.actualizar);
}
