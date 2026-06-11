import type { FastifyInstance } from "fastify";
import { logosController } from "../controllers/logos.controller";

export async function logosRoutes(app: FastifyInstance) {
  app.get("/", logosController.listar);
  app.post("/", logosController.subir);
  app.delete("/:id", logosController.eliminar);
}
