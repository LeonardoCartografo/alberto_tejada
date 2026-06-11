export type Capa = {
  id: number;
  nombre: string;
  tabla: string;
  tipo: "punto" | "linea" | "poligono";
  srid: number;
  // Tolerancia de simplificación (grados, SRID 4326). CONSERVADORA: prioriza
  // calidad. ~0.00002° ≈ 2 m → imperceptible en vista de ciudad, sólo quita
  // vértices redundantes. 0/undefined = sin simplificar (geometría full).
  // Los lotes (parcelas chicas, capa de trabajo) NO se simplifican.
  simplify?: number;
};

const CAPAS: Capa[] = [
  { id: 2, nombre: "Comunas SJL",                     tabla: "presentaciones.comunas_sjl",      tipo: "poligono", srid: 4326, simplify: 0.00002 },
  { id: 3, nombre: "Comuna 10 (subsectores)",         tabla: "presentaciones.comuna_10",        tipo: "poligono", srid: 4326, simplify: 0.00001 },
  { id: 4, nombre: "Subsector C",                     tabla: "presentaciones.subsector_c",      tipo: "poligono", srid: 4326 },
  { id: 7, nombre: "Provincia de Lima — distritos",   tabla: "presentaciones.provincia_lima",   tipo: "poligono", srid: 4326, simplify: 0.00002 },
  { id: 8, nombre: "Lotes Subsector C — intención por partido", tabla: "presentaciones.lotes_intencion", tipo: "poligono", srid: 4326 },
  { id: 9, nombre: "Lotes Subsector C — puntos (intención)",    tabla: "presentaciones.lotes_intencion_puntos", tipo: "punto", srid: 4326 },
  // Recolección de campo: capa PÚBLICA anonimizada (vista recoleccion_puntos_pub,
  // sin nombre/teléfono, GPS snapeado ~300 m). La crea initRecoleccion() al boot.
  { id: 20, nombre: "Recolección de campo (puntos)", tabla: "presentaciones.recoleccion_puntos_pub", tipo: "punto", srid: 4326 },
  { id: 10, nombre: "Bodegas",                        tabla: "presentaciones.bodegas",          tipo: "punto", srid: 4326 },
  { id: 11, nombre: "Paneles publicitarios",          tabla: "presentaciones.paneles",          tipo: "punto", srid: 4326 },
];

export const capasService = {
  listar(): Capa[] {
    return CAPAS;
  },
  obtener(id: number): Capa | undefined {
    return CAPAS.find((c) => c.id === id);
  },
};
