// Integración con el microservicio de assets (assets.goberna.us) vía el SDK
// oficial @goberna/assets-sdk (vendorizado en backend/vendor/). La API key es un
// secreto de servidor (env), nunca va al frontend. El SDK reintenta 429/5xx y
// expone errores tipados (AssetsError).
import { AssetsClient } from "@goberna/assets-sdk";

const KEY = process.env.ASSETS_API_KEY ?? "";

export function assetsConfigurado(): boolean {
  return KEY.length > 0;
}

export const assets = new AssetsClient({
  baseUrl: process.env.ASSETS_SERVICE_URL ?? "https://assets.goberna.us",
  apiKey: KEY,
});
