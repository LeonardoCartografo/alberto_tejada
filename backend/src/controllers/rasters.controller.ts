import type { FastifyRequest, FastifyReply } from "fastify";
import { contenidoCoincide } from "../services/archivos.service";
import {
  rastersService,
  boundsValido,
  type Bounds,
} from "../services/rasters.service";

// Categoría de heatmap (VDU, VBL, VIM, ...). Restringido para evitar valores raros.
const CAT_RE = /^[A-Za-z0-9_-]{1,16}$/;

function leerBoundsField(fields: unknown): string | undefined {
  const f = (fields as Record<string, { value?: string } | { value?: string }[]>)
    ?.bounds;
  if (!f) return undefined;
  return Array.isArray(f) ? f[0]?.value : f.value;
}

function requiereConfig(reply: FastifyReply): boolean {
  if (!rastersService.configurado()) {
    reply
      .code(503)
      .send({ error: "assets no configurado: falta ASSETS_API_KEY en el backend" });
    return true;
  }
  return false;
}

export const rastersController = {
  async listar(req: FastifyRequest, reply: FastifyReply) {
    try {
      const rasters = await rastersService.listar();
      return reply.send({ total: rasters.length, rasters });
    } catch (e) {
      // assets caído no debe romper el geovisor: degradar a lista vacía.
      req.log.error(e);
      return reply.send({ total: 0, rasters: [] });
    }
  },

  async subir(
    req: FastifyRequest<{ Params: { cat: string } }>,
    reply: FastifyReply,
  ) {
    if (requiereConfig(reply)) return;

    const cat = req.params.cat;
    if (!CAT_RE.test(cat)) {
      return reply
        .code(400)
        .send({ error: "categoría inválida (alfanumérica, 1-16 chars)" });
    }

    const data = await req.file();
    if (!data) {
      return reply
        .code(400)
        .send({ error: "no se envió archivo (multipart, campo 'file')" });
    }
    if (data.mimetype !== "image/png") {
      return reply.code(415).send({ error: "el heatmap debe ser PNG (image/png)" });
    }

    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch {
      return reply.code(413).send({ error: "archivo demasiado grande" });
    }
    if (!contenidoCoincide("image/png", buffer)) {
      return reply.code(415).send({ error: "el contenido no es un PNG válido" });
    }

    // bounds: campo de texto JSON [[s,w],[n,e]], enviado ANTES del file.
    const raw = leerBoundsField(data.fields);
    if (!raw) {
      return reply.code(400).send({
        error: "falta el campo 'bounds' (JSON [[s,w],[n,e]]), enviarlo antes de 'file'",
      });
    }
    let bounds: Bounds;
    try {
      const parsed = JSON.parse(raw);
      if (!boundsValido(parsed)) throw new Error("shape");
      bounds = parsed;
    } catch {
      return reply
        .code(400)
        .send({ error: "bounds inválido: se espera JSON [[south,west],[north,east]]" });
    }

    try {
      const raster = await rastersService.guardar(cat, buffer, bounds);
      return reply.code(201).send(raster);
    } catch (e) {
      req.log.error(e);
      return reply
        .code(502)
        .send({ error: e instanceof Error ? e.message : "Error subiendo a assets" });
    }
  },

  async eliminar(
    req: FastifyRequest<{ Params: { cat: string } }>,
    reply: FastifyReply,
  ) {
    if (requiereConfig(reply)) return;
    const cat = req.params.cat;
    if (!CAT_RE.test(cat)) {
      return reply.code(400).send({ error: "categoría inválida" });
    }
    try {
      const existia = await rastersService.eliminar(cat);
      if (!existia) return reply.code(404).send({ error: "heatmap no encontrado" });
      return reply.send({ eliminado: true, cat });
    } catch (e) {
      req.log.error(e);
      return reply
        .code(502)
        .send({ error: e instanceof Error ? e.message : "Error borrando en assets" });
    }
  },
};
