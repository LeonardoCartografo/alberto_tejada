import type { FastifyInstance } from "fastify";
import { galeriaController } from "../controllers/galeria.controller";

export async function galeriaRoutes(app: FastifyInstance) {
  app.get("/carpetas", galeriaController.listarCarpetas);
  app.post("/carpetas", galeriaController.crearCarpeta);
  app.patch("/carpetas/:id", galeriaController.renombrarCarpeta);
  app.delete("/carpetas/:id", galeriaController.eliminarCarpeta);

  app.get("/carpetas/:id/fotos", galeriaController.listarFotos);
  app.post("/carpetas/:id/fotos", galeriaController.subirFoto);
  app.delete("/fotos/:id", galeriaController.eliminarFoto);
}
