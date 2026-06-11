import type { FastifyInstance } from "fastify";
import { rastersController } from "../controllers/rasters.controller";

export async function rastersRoutes(app: FastifyInstance) {
  app.get("/", rastersController.listar);
  app.post("/:cat", rastersController.subir);
  app.delete("/:cat", rastersController.eliminar);
}
