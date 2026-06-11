import type { FastifyInstance } from "fastify";
import { capasController } from "../controllers/capas.controller";

export async function capasRoutes(app: FastifyInstance) {
  app.get("/", capasController.listar);
  app.get("/:id", capasController.obtener);
  app.get("/:id/geojson", capasController.geojson);
}
