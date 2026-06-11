import type { FastifyInstance } from "fastify";
import { archivosController } from "../controllers/archivos.controller";

export async function archivosRoutes(app: FastifyInstance) {
  app.get("/", archivosController.listar);
  app.post("/", archivosController.subir);
  app.get("/:id", archivosController.obtener);
  app.delete("/:id", archivosController.eliminar);
}
