// Configuración de las 6 capas temáticas del visor.
// Todas leen del mismo FeatureCollection (public/layers/distritos_lima.geojson,
// 43 distritos de Lima) y se pintan por un campo distinto.

export type LayerInfo = {
  desc: string;       // qué es la capa
  comoLeer: string;   // cómo se lee el color
  estrategia: string; // lectura estratégica de campaña
  nota?: string;      // advertencia metodológica opcional
};

export type LayerCat = {
  id: string;
  label: string;
  field: string;
  kind: "categorical";
  categories: { value: string; label: string; color: string }[];
  info: LayerInfo;
};

export type LayerGrad = {
  id: string;
  label: string;
  field: string;
  kind: "graduated";
  ramp: string[];
  unit?: string;
  decimals?: number;
  info: LayerInfo;
};

export type LayerDef = LayerCat | LayerGrad;

const RAMPA_AZUL = ["#cfe0f4", "#9cc0e6", "#6699d4", "#3a73c2", "#1b4f9c"];
const RAMPA_VERDE = ["#d2ead0", "#a0d098", "#69b96b", "#3a9a4f", "#1d6838"];
const RAMPA_NARANJA = ["#f6d6b3", "#eeb673", "#e6913e", "#d4751c", "#a44f0a"];

export const LAYERS: LayerDef[] = [
  {
    id: "oportunidad",
    label: "Índice de oportunidad",
    field: "oportunidad_cat",
    kind: "categorical",
    categories: [
      { value: "Bastión a construir", label: "Bastión a construir", color: "#c0392b" },
      { value: "Territorio en disputa", label: "Territorio en disputa", color: "#f1c40f" },
      { value: "Territorio ajeno", label: "Territorio ajeno", color: "#b9c2cc" },
    ],
    info: {
      desc: "La capa que convierte el diagnóstico en decisión. Combina tres factores por distrito —peso electoral, afinidad del mensaje y debilidad de los competidores— en un solo índice de prioridad.",
      comoLeer: "Tres niveles: rojo, bastión a construir (alta oportunidad); amarillo, territorio en disputa; gris, territorio ajeno.",
      estrategia: "Ordena la campaña en el terreno: la gira de escucha y los paneles arrancan por los bastiones, los grandes conos donde hay afinidad y ningún rival consolida.",
    },
  },
  {
    id: "ideopolitica",
    label: "Ideopolítica (Nolan)",
    field: "ideo_cuadrante",
    kind: "categorical",
    categories: [
      { value: "Estatista · Conservador (populista)", label: "Estatista · Conservador (populista)", color: "#b0301f" },
      { value: "Mercado · Conservador (derecha)", label: "Mercado · Conservador (derecha)", color: "#e67e22" },
      { value: "Estatista · Liberal (progresista)", label: "Estatista · Liberal (progresista)", color: "#27ae60" },
      { value: "Mercado · Liberal", label: "Mercado · Liberal", color: "#2980b9" },
    ],
    info: {
      desc: "Ubica a cada distrito en los dos ejes del test de Nolan: el económico (Estado ↔ mercado) y el social (autoridad/conservador ↔ liberal).",
      comoLeer: "Cuatro cuadrantes. El candidato y el limeño promedio comparten el cuadrante estatista-conservador (populista).",
      estrategia: "Revela la afinidad ideológica natural: el voto se disputa mejor donde el distrito piensa parecido al candidato.",
      nota: "Aproximación a partir del voto de mano dura y el NSE, no una medición directa.",
    },
  },
  {
    id: "perfil",
    label: "Perfil dominante",
    field: "perfil",
    kind: "categorical",
    categories: [
      { value: "Emprendedor migrante (cono)", label: "Emprendedor migrante (cono)", color: "#e74c3c" },
      { value: "Comerciante popular emergente", label: "Comerciante popular emergente", color: "#e67e22" },
      { value: "Familia trabajadora popular", label: "Familia trabajadora popular", color: "#f39c12" },
      { value: "Clase media consolidada", label: "Clase media consolidada", color: "#16a085" },
      { value: "Vecino acomodado", label: "Vecino acomodado", color: "#34495e" },
    ],
    info: {
      desc: "El tipo de votante predominante en cada distrito, construido a partir del nivel socioeconómico y la actividad económica.",
      comoLeer: "Cinco perfiles, del emprendedor migrante de los conos al vecino acomodado consolidado.",
      estrategia: "El mensaje —desarrollo humano, ciudad vivible, ciudad de migrantes— prende fuerte en los perfiles populares y migrantes, y tibio en el vecino acomodado.",
    },
  },
  {
    id: "migracion",
    label: "Migración (%)",
    field: "migrante_pct",
    kind: "graduated",
    ramp: RAMPA_AZUL,
    unit: "%",
    decimals: 1,
    info: {
      desc: "Proporción de población migrante o hija de migrantes: personas cuya madre vivía en otro distrito al nacer (Censo 2017).",
      comoLeer: "Cuanto más intenso el azul, mayor la presencia migrante en el distrito.",
      estrategia: "Sostiene el relato 'Lima, ciudad de migrantes': la historia del candidato es la historia de la mayoría.",
    },
  },
  {
    id: "edad",
    label: "Edad mediana",
    field: "edad_mediana",
    kind: "graduated",
    ramp: RAMPA_VERDE,
    unit: " años",
    decimals: 1,
    info: {
      desc: "La edad que parte en dos a la población del distrito (Censo 2017): la mitad es más joven y la mitad más adulta.",
      comoLeer: "Verde más intenso = población más adulta; más claro = distritos más jóvenes.",
      estrategia: "Los distritos jóvenes piden deporte, cultura y contenido digital; los más adultos, salud, seguridad y servicios.",
    },
  },
  {
    id: "nse",
    label: "NSE A/B (%)",
    field: "nse_ab",
    kind: "graduated",
    ramp: RAMPA_NARANJA,
    unit: "%",
    decimals: 1,
    info: {
      desc: "Porcentaje de hogares de nivel socioeconómico alto (A/B), según la clasificación de APEIM.",
      comoLeer: "Naranja más intenso = mayor concentración de hogares acomodados.",
      estrategia: "El NSE alto es el terreno natural de Bruce y Nieto; la oportunidad del candidato está en los distritos C, D y E.",
    },
  },
];
