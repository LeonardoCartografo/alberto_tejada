import type { FastifyInstance } from "fastify";
import { recoleccionController } from "../controllers/recoleccion.controller";

export async function recoleccionRoutes(app: FastifyInstance) {
  // POST /recoleccion — carga un punto de campo (nombre + teléfono + ubicación + intención).
  app.post("/", recoleccionController.crear);
  // GET /recoleccion/cobertura — cobertura agregada por distrito de Lima (denominador honesto).
  app.get("/cobertura", recoleccionController.cobertura);
  // GET /recoleccion/stats — contador de poder (agregados: votos duros, total, hoy).
  app.get("/stats", recoleccionController.stats);
  // GET /recoleccion/territorio?nivel= — drill-down (distrito|comuna|subsector + cobertura).
  app.get("/territorio", recoleccionController.territorio);
}
