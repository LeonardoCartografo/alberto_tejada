import { useEffect, useMemo, useState } from "react";
import { MapContainer, GeoJSON, useMap } from "react-leaflet";
import L from "leaflet";
import type { FeatureCollection, Feature } from "geojson";
import type { PathOptions, Layer as LeafletLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import "./guia.css";
import { LAYERS, type LayerDef } from "./layers.config";

const GEOJSON_URL = "/layers/distritos_lima.geojson";

// íconos finos (stroke = currentColor → toman el color del encabezado)
const sx = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const ICON = {
  info: (<svg {...sx}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5h.01" /></svg>),
  eye: (<svg {...sx}><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.6" /></svg>),
  target: (<svg {...sx}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></svg>),
  warn: (<svg {...sx}><path d="M12 3 2.5 20h19L12 3z" /><path d="M12 10v4M12 17h.01" /></svg>),
};

type Range = { min: number; max: number };

function gradColor(v: number | null, min: number, max: number, ramp: string[]): string {
  if (v == null || Number.isNaN(v)) return "#dfe3e8";
  const span = max - min || 1;
  const t = Math.max(0, Math.min(1, (v - min) / span));
  const i = Math.min(ramp.length - 1, Math.floor(t * ramp.length));
  return ramp[i];
}
function colorFor(layer: LayerDef, props: Record<string, unknown>, range: Range): string {
  const val = props[layer.field];
  if (layer.kind === "categorical") {
    const c = layer.categories.find((c) => c.value === val);
    return c ? c.color : "#dfe3e8";
  }
  const num = typeof val === "number" ? val : val == null ? null : Number(val);
  return gradColor(num, range.min, range.max, layer.ramp);
}

// Encuadra los datos y RE-encuadra ante cualquier cambio de tamaño del
// contenedor (ResizeObserver) → el mapa siempre llena su espacio.
function FitToData({ fc }: { fc: FeatureCollection | null }) {
  const map = useMap();
  useEffect(() => {
    if (!fc) return;
    const bounds = L.geoJSON(fc).getBounds();
    if (!bounds.isValid()) return;
    const refit = () => {
      map.invalidateSize();
      map.fitBounds(bounds, { padding: [16, 16] });
    };
    refit();
    const ro = new ResizeObserver(() => refit());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [fc, map]);
  return null;
}

const fmtNum = (v: unknown, dec = 1, unit = "") =>
  v == null || v === "" ? "—" : `${typeof v === "number" ? v.toFixed(dec) : v}${unit}`;

export default function GuiaEstrategica() {
  const [fc, setFc] = useState<FeatureCollection | null>(null);
  const [activeId, setActiveId] = useState<string>(LAYERS[0].id);
  const [error, setError] = useState<string | null>(null);

  const layer = useMemo(() => LAYERS.find((l) => l.id === activeId)!, [activeId]);
  // color de acento de la capa activa (categoría principal o extremo de la rampa)
  const accent = layer.kind === "categorical" ? layer.categories[0].color : layer.ramp[layer.ramp.length - 1];

  useEffect(() => {
    fetch(GEOJSON_URL)
      .then((r) => { if (!r.ok) throw new Error("No se pudo cargar la capa"); return r.json(); })
      .then((d: FeatureCollection) => setFc(d))
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const range = useMemo<Range>(() => {
    if (layer.kind !== "graduated" || !fc) return { min: 0, max: 1 };
    const vals = fc.features
      .map((f) => f.properties?.[layer.field])
      .filter((v): v is number => typeof v === "number");
    return { min: Math.min(...vals), max: Math.max(...vals) };
  }, [layer, fc]);

  const counts = useMemo<Record<string, number>>(() => {
    if (layer.kind !== "categorical" || !fc) return {};
    const c: Record<string, number> = {};
    for (const f of fc.features) {
      const v = String(f.properties?.[layer.field] ?? "");
      c[v] = (c[v] ?? 0) + 1;
    }
    return c;
  }, [layer, fc]);

  const style = (feature?: Feature): PathOptions => ({
    fillColor: colorFor(layer, (feature?.properties ?? {}) as Record<string, unknown>, range),
    color: "#ffffff",
    weight: 1,
    fillOpacity: 0.92,
  });

  // Tooltip compacto: SOLO el dato de la capa activa (su lógica cambia con la capa).
  const onEachFeature = (feature: Feature, lyr: LeafletLayer) => {
    const p = (feature.properties ?? {}) as Record<string, unknown>;
    const raw = p[layer.field];
    const val = layer.kind === "graduated"
      ? fmtNum(raw, layer.decimals ?? 1, layer.unit ?? "")
      : (raw == null || raw === "" ? "—" : String(raw));
    const color = colorFor(layer, p, range);
    const html = `
      <div class="geo-tip2">
        <div class="geo-tip2-dist">${p.distrito ?? ""}</div>
        <div class="geo-tip2-macro">Macro · ${p.macro ?? "—"}</div>
        <div class="geo-tip2-kick">${layer.label}</div>
        <div class="geo-tip2-val"><span class="geo-tip2-dot" style="background:${color}"></span>${val}</div>
      </div>`;
    lyr.bindTooltip(html, { sticky: true, direction: "top", className: "geo-tip-wrap", opacity: 1 });
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="/iso-goberna.svg" alt="Goberna" className="brand-logo-img" />
          <span>GUÍA ESTRATÉGICA DE CAMPAÑA</span>
        </div>
        <div className="topbar-right">
          <div className="topbar-title">Alberto Tejada</div>
        </div>
      </header>

      <div className="body">
        {/* SIDEBAR ÚNICO IZQUIERDA: leyenda (arriba) + explicación (abajo) */}
        <aside className="sidebar ge-side">
          <div className="sb-section-head">Leyenda · {layer.label}</div>
          <div className="ge-legend">
            {layer.kind === "categorical" ? (
              layer.categories.map((c) => (
                <div key={c.value} className="ge-legend-row">
                  <span className="ge-swatch" style={{ background: c.color }} />
                  <span className="ge-legend-label">{c.label}</span>
                  <span className="ge-legend-count">{counts[c.value] ?? 0}</span>
                </div>
              ))
            ) : (
              <div className="ge-grad">
                <div className="ge-grad-bar">
                  {layer.ramp.map((c, i) => (<span key={i} style={{ background: c }} />))}
                </div>
                <div className="ge-grad-ticks">
                  <span>{range.min.toFixed(layer.decimals ?? 1)}{layer.unit}</span>
                  <span>{((range.min + range.max) / 2).toFixed(layer.decimals ?? 1)}{layer.unit}</span>
                  <span>{range.max.toFixed(layer.decimals ?? 1)}{layer.unit}</span>
                </div>
              </div>
            )}
          </div>

          <div className="ge-divider" />

          <div className="ge-explain">
            <div className="ge-explain-kicker"><span className="ge-dot" style={{ background: accent }} /> Capa activa</div>
            <h2 className="ge-explain-title">{layer.label}</h2>
            <div className="ge-accentline" style={{ background: accent }} />

            <section className="ge-blk">
              <div className="ge-blk-h">{ICON.info} Qué es</div>
              <p>{layer.info.desc}</p>
            </section>
            <section className="ge-blk">
              <div className="ge-blk-h">{ICON.eye} Cómo se lee</div>
              <p>{layer.info.comoLeer}</p>
            </section>
            <section className="ge-blk">
              <div className="ge-blk-h">{ICON.target} Lectura estratégica</div>
              <p>{layer.info.estrategia}</p>
            </section>
            {layer.info.nota && (
              <div className="ge-note">{ICON.warn}<span>{layer.info.nota}</span></div>
            )}
          </div>
          {error && <div className="ge-error">⚠ {error}</div>}
        </aside>

        {/* MAPA grande + botones flotantes arriba */}
        <main className="map-wrap">
          <div className="ge-floatbar" role="tablist" aria-label="Capas">
            {LAYERS.map((l, i) => (
              <button
                key={l.id}
                role="tab"
                aria-selected={activeId === l.id}
                onClick={() => setActiveId(l.id)}
                className={`ge-float-btn ${activeId === l.id ? "is-active" : ""}`}
              >
                <span className="ge-float-idx">{String(i + 1).padStart(2, "0")}</span>
                <span className="ge-float-lbl">{l.label}</span>
              </button>
            ))}
          </div>

          {!fc && !error && (
            <div className="map-loading"><div className="spinner" /><span>Cargando capa…</span></div>
          )}
          <MapContainer
            center={[-11.85, -76.9]}
            zoom={10}
            zoomControl={false}
            attributionControl={false}
            dragging={false}
            scrollWheelZoom={false}
            doubleClickZoom={false}
            touchZoom={false}
            boxZoom={false}
            keyboard={false}
            preferCanvas
            style={{ height: "100%", width: "100%" }}
          >
            {fc && (
              <GeoJSON key={activeId} data={fc} style={style} onEachFeature={onEachFeature} />
            )}
            <FitToData fc={fc} />
          </MapContainer>
        </main>
      </div>
    </div>
  );
}
