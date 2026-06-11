import type { FastifyRequest, FastifyReply } from "fastify";
import {
  recoleccionService,
  dentroDeLima,
  CATEGORIAS,
  type Categoria,
} from "../services/recoleccion.service";

type Body = {
  nombre?: unknown;
  telefono?: unknown;
  lat?: unknown;
  lng?: unknown;
  accuracy?: unknown;
  categoria?: unknown;
  clientId?: unknown;
  agenteId?: unknown;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Rate-limit en memoria por IP (ventana deslizante). Requiere trustProxy en
// Fastify para que req.ip sea la IP real del cliente detrás de nginx, no la del
// proxy. Hardening posterior: @fastify/rate-limit con store compartido.
const RL_WINDOW_MS = 60_000;
const RL_MAX = 40; // 40 cargas/min por IP real
const rlHits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (rlHits.get(ip) ?? []).filter((t) => now - t < RL_WINDOW_MS);
  hits.push(now);
  rlHits.set(ip, hits);
  if (rlHits.size > 5000) rlHits.clear(); // cota de memoria defensiva
  return hits.length > RL_MAX;
}

export const recoleccionController = {
  async crear(req: FastifyRequest<{ Body: Body }>, reply: FastifyReply) {
    if (rateLimited(req.ip)) {
      return reply.code(429).send({ error: "Demasiadas cargas, espera un momento" });
    }
    const b = req.body ?? {};
    const nombre = typeof b.nombre === "string" ? b.nombre.trim() : "";
    const telefono = typeof b.telefono === "string" ? b.telefono.trim() : "";
    const lat = typeof b.lat === "number" ? b.lat : Number(b.lat);
    const lng = typeof b.lng === "number" ? b.lng : Number(b.lng);
    const accuracyRaw =
      b.accuracy == null || b.accuracy === "" ? null : Number(b.accuracy);
    const accuracy =
      accuracyRaw != null && Number.isFinite(accuracyRaw) ? accuracyRaw : null;

    // categoría opcional, pero si viene debe ser válida.
    let categoria: Categoria | null = null;
    if (b.categoria != null && b.categoria !== "") {
      if (
        typeof b.categoria !== "string" ||
        !CATEGORIAS.includes(b.categoria as Categoria)
      ) {
        return reply.code(400).send({ error: "Categoría inválida" });
      }
      categoria = b.categoria as Categoria;
    }
    // client_id OBLIGATORIO (idempotencia): toda fila participa de la unicidad,
    // así reintentos/offline-sync no duplican ni inflan el contador con NULLs.
    if (typeof b.clientId !== "string" || !UUID_RE.test(b.clientId)) {
      return reply.code(400).send({ error: "client_id inválido" });
    }
    const clientId = b.clientId;
    const agenteId =
      typeof b.agenteId === "string" && b.agenteId.trim()
        ? b.agenteId.trim().slice(0, 60)
        : null;

    if (!nombre || nombre.length > 120)
      return reply.code(400).send({ error: "Nombre inválido" });
    if (!telefono || telefono.length > 40)
      return reply.code(400).send({ error: "Teléfono inválido" });
    if (!Number.isFinite(lat) || !Number.isFinite(lng))
      return reply.code(400).send({ error: "Coordenadas inválidas" });
    if (!dentroDeLima(lat, lng))
      return reply.code(400).send({ error: "La ubicación está fuera de Lima" });

    try {
      const { id, duplicado } = await recoleccionService.crear({
        nombre,
        telefono,
        lat,
        lng,
        accuracy,
        categoria,
        clientId,
        agenteId,
      });
      // Idempotente: si era duplicado (mismo client_id), 200 sin re-crear.
      return reply.code(duplicado ? 200 : 201).send({ ok: true, id, duplicado });
    } catch (e) {
      req.log.error(e); // detalle completo al log, genérico al cliente
      return reply.code(500).send({ error: "Error interno" });
    }
  },

  async cobertura(req: FastifyRequest, reply: FastifyReply) {
    try {
      const unidades = await recoleccionService.cobertura();
      return reply.send({ nivel: "distrito", unidades });
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: "Error interno" });
    }
  },

  async stats(req: FastifyRequest, reply: FastifyReply) {
    try {
      const stats = await recoleccionService.stats();
      return reply.header("Cache-Control", "no-store").send(stats);
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: "Error interno" });
    }
  },

  // Drill-down: unidades del `nivel` (distrito|comuna|subsector) + su cobertura.
  // En Lima cada nivel inferior YA es el conjunto de hijos, así que no hay filtro
  // por parent: la jerarquía es distrito(SJL) -> comuna -> subsector(Comuna 10).
  async territorio(
    req: FastifyRequest<{ Querystring: { nivel?: string } }>,
    reply: FastifyReply,
  ) {
    try {
      const nivel =
        typeof req.query.nivel === "string" ? req.query.nivel : "distrito";
      const fc = await recoleccionService.territorio(nivel);
      if (!fc) return reply.code(400).send({ error: "Nivel inválido" });
      return reply
        .header("Cache-Control", "public, max-age=60")
        .type("application/json")
        .send(fc);
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: "Error interno" });
    }
  },
};
