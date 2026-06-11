import type { FastifyInstance } from "fastify";
import { candidatosController } from "../controllers/candidatos.controller";

export async function candidatosRoutes(app: FastifyInstance) {
  app.get("/foto", candidatosController.obtener);
  app.post("/foto", candidatosController.subir);
}
