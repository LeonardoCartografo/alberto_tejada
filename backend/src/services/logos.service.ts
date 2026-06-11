import { assets, assetsConfigurado } from "../lib/assets";

// Galería de logos de organizaciones políticas. Viven en goberna-assets como
// category=logo, entity_type=partido. Pool compartido: cualquier logo se puede
// elegir para cualquier slot (P1/P2/P3). El slot guarda el public_url.
const CATEGORY = "logo" as const;
const ENTITY_TYPE = "partido" as const;

// MIME permitidos para la categoría 'logo' en assets.
export const LOGO_MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/svg+xml": ".svg",
  "image/webp": ".webp",
};

export type Logo = {
  id: string;
  url: string; // public_url del CDN
  nombre: string; // alt_text / nombre original
  mime: string;
};

function toLogo(a: {
  id: string;
  public_url: string;
  alt_text: string | null;
  mime_type: string;
}): Logo {
  return {
    id: a.id,
    url: a.public_url,
    nombre: a.alt_text ?? "logo",
    mime: a.mime_type,
  };
}

// slug seguro para entity_id ([A-Za-z0-9_-]); fallback 'logo' si queda vacío.
function slug(nombre: string): string {
  const s = nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // saca diacríticos
    .replace(/\.[a-z0-9]+$/i, "") // saca extensión
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return s || "logo";
}

export const logosService = {
  configurado: assetsConfigurado,

  async listar(): Promise<Logo[]> {
    if (!assetsConfigurado()) return [];
    const { items } = await assets.listAssets({ category: CATEGORY, limit: 200 });
    return items.map(toLogo);
  },

  async subir(params: {
    buffer: Buffer;
    mime: string;
    nombre: string;
  }): Promise<Logo> {
    const created = await assets.uploadAsset({
      file: new Blob([new Uint8Array(params.buffer)], { type: params.mime }),
      filename: params.nombre,
      entityType: ENTITY_TYPE,
      entityId: slug(params.nombre),
      category: CATEGORY,
      altText: params.nombre.slice(0, 255),
    });
    return {
      id: created.id,
      url: created.public_url,
      nombre: params.nombre,
      mime: params.mime,
    };
  },

  async eliminar(id: string): Promise<void> {
    await assets.deleteAsset(id);
  },
};
