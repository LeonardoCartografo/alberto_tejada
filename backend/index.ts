import { mkdirSync } from "node:fs";
import Fastify from "fastify";
import cors from "@fastify/cors";
import staticPlugin from "@fastify/static";
import multipart from "@fastify/multipart";
import { capasRoutes } from "./src/routes/capas.routes";
import { organizacionesRoutes } from "./src/routes/organizaciones.routes";
import { archivosRoutes } from "./src/routes/archivos.routes";
import { rastersRoutes } from "./src/routes/rasters.routes";
import { logosRoutes } from "./src/routes/logos.routes";
import { galeriaRoutes } from "./src/routes/galeria.routes";
import { recoleccionRoutes } from "./src/routes/recoleccion.routes";
import { candidatosRoutes } from "./src/routes/candidatos.routes";
import { UPLOADS_DIR } from "./src/services/archivos.service";
import { initGaleria } from "./src/services/galeria.service";
import { initRecoleccion } from "./src/services/recoleccion.service";

// Heatmaps ahora viven en assets.goberna.us (ver /rasters). El static /raster/
// se mantiene como fallback para el frontend aún no migrado y otros rasters.
const RASTER_DIR = process.env.RASTER_PATH ?? "/srv/cartografia-electoral/rasters";

// bodyLimit alto: los logos viajan como data-URL base64 en el PUT de config.
// trustProxy 'loopback': nginx corre en la misma máquina y reenvía al backend;
// así req.ip es la IP real del cliente (X-Forwarded-For) y el rate-limit de
// /recoleccion no agrupa a todos detrás de la IP del proxy.
const app = Fastify({
  logger: true,
  bodyLimit: 8 * 1024 * 1024,
  trustProxy: "loopback",
});

await app.register(cors, { origin: true });

// La compresión la hace nginx (gzip on / gzip_types application/json) + Cloudflare
// (brotli en el borde). NO se usa @fastify/compress: con el GeoJSON pre-serializado
// (::text → reply.send(string)) devolvía un body comprimido VACÍO. nginx comprime
// la respuesta plana del backend correctamente.

// Uploads de la galería: archivos reales vía multipart (no base64). Límite 10 MB.
await app.register(multipart, {
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

mkdirSync(RASTER_DIR, { recursive: true });
await app.register(staticPlugin, {
  root: RASTER_DIR,
  prefix: "/raster/",
  decorateReply: false,
});

// Descarga de la galería: sirve los binarios subidos desde UPLOADS_DIR.
// mkdir previo: @fastify/static valida que el root exista al arrancar.
try {
  mkdirSync(UPLOADS_DIR, { recursive: true });
} catch (e) {
  console.error(
    `No se puede crear UPLOADS_DIR=${UPLOADS_DIR}:`,
    e instanceof Error ? e.message : e,
  );
  process.exit(1);
}
await app.register(staticPlugin, {
  root: UPLOADS_DIR,
  prefix: "/archivos/files/",
  decorateReply: false,
  setHeaders(res, path) {
    // nosniff evita que el browser reinterprete el contenido; los SVG se
    // fuerzan a descarga para neutralizar XSS almacenado (scripts inline).
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (path.endsWith(".svg")) {
      res.setHeader("Content-Disposition", "attachment");
    }
  },
});

app.get("/", async () => ({
  message: "Geovisor backend OK",
  service: "goberna-geovisor-api",
}));

await app.register(capasRoutes, { prefix: "/capas" });
await app.register(organizacionesRoutes, { prefix: "/organizaciones" });
await app.register(archivosRoutes, { prefix: "/archivos" });
await app.register(rastersRoutes, { prefix: "/rasters" });
await app.register(logosRoutes, { prefix: "/logos" });
await app.register(galeriaRoutes, { prefix: "/galeria" });
await app.register(recoleccionRoutes, { prefix: "/recoleccion" });
await app.register(candidatosRoutes, { prefix: "/candidatos" });

// DDL idempotente (el deploy no corre migraciones). No bloquea el arranque si la
// DB no está lista todavía.
initGaleria().catch((e) => app.log.error({ e }, "initGaleria falló"));
initRecoleccion().catch((e) => app.log.error({ e }, "initRecoleccion falló"));

const PORT = Number(process.env.PORT) || 3000;
app.listen({ port: PORT, host: "0.0.0.0" }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});