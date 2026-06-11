import { assets, assetsConfigurado } from "../lib/assets";

const CATEGORY = "foto_perfil" as const;
const ENTITY_TYPE = "candidato" as const;

export const CANDIDATO_MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png":  ".png",
  "image/webp": ".webp",
};

export type FotoCandidato = {
  id:     string;
  url:    string;
  nombre: string;
  mime:   string;
};

function toFoto(a: {
  id: string;
  public_url: string;
  alt_text: string | null;
  mime_type: string;
}): FotoCandidato {
  return { id: a.id, url: a.public_url, nombre: a.alt_text ?? "candidato", mime: a.mime_type };
}

export const candidatosService = {
  configurado: assetsConfigurado,

  async obtener(): Promise<FotoCandidato | null> {
    if (!assetsConfigurado()) return null;
    const { items } = await assets.listAssets({ category: CATEGORY, limit: 1 });
    const first = items[0];
    return first ? toFoto(first) : null;
  },

  async subir(params: { buffer: Buffer; mime: string; nombre: string }): Promise<FotoCandidato> {
    const created = await assets.uploadAsset({
      file:       new Blob([new Uint8Array(params.buffer)], { type: params.mime }),
      filename:   params.nombre,
      entityType: ENTITY_TYPE,
      entityId:   "alberto-tejada",
      category:   CATEGORY,
      altText:    "Alberto Tejada",
    });
    return { id: created.id, url: created.public_url, nombre: params.nombre, mime: params.mime };
  },
};
