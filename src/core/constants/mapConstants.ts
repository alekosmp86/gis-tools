import { DiscrepancyType } from "@/core/types/comparison";
import { MapStrokePattern, type MapFeatureStyle, type MapTypeLineStyle, type TileLayerConfig } from "@/core/types/map";

export const DEFAULT_MAP_FEATURE_STYLE: MapFeatureStyle = {
  color: "#06b6d4",
  fillColor: "#06b6d4",
  weight: 3.5,
  opacity: 0.9,
  fillOpacity: 0.35,
  pointRadius: 7,
  strokePattern: MapStrokePattern.SOLID,
  overrideDiscrepancyColors: false,
};

export const MAP_STYLE_PRESET_COLORS = [
  { label: "Cian Eléctrico", hex: "#06b6d4" },
  { label: "Azul Océano", hex: "#3b82f6" },
  { label: "Esmeralda", hex: "#10b981" },
  { label: "Ámbar", hex: "#f59e0b" },
  { label: "Coral / Rosa", hex: "#f43f5e" },
  { label: "Violeta", hex: "#8b5cf6" },
  { label: "Blanco Brillante", hex: "#f8fafc" },
] as const;

export function getDashArrayFromPattern(pattern: MapStrokePattern): string | undefined {
  switch (pattern) {
    case MapStrokePattern.DASHED:
      return "6, 6";
    case MapStrokePattern.DOTTED:
      return "2, 5";
    case MapStrokePattern.SOLID:
    default:
      return undefined;
  }
}


export const BASEMAP_TILES: Record<string, TileLayerConfig> = {
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    maxZoom: 19,
    attribution: "OpenStreetMap",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 18,
    attribution: "Esri Satellite",
  },
  dark: {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    subdomains: "abcd",
    maxZoom: 19,
    attribution: "CartoDB Dark",
  },
};

/** Feature roles of a two-layer comparison (old and new outline of one padrón): the `_discrepancyType` values that colour them. */
export const MAP_ROLE_TYPE = {
  OLD: "PADRON_ANTERIOR",
  NEW: "PADRON_NUEVO",
} as const;

export const MAP_SECTION_TYPE = {
  OLD: "TRAMO_ANTERIOR",
  NEW: "TRAMO_NUEVO",
  URBAN_ZONE: "PADRON_ZONA_URBANA",
  RURAL_ZONE: "PADRON_ZONA_RURAL",
  LOCALITY: "LOCALIDAD_POLIGONO",
  DEPARTMENT: "DEPARTAMENTO_POLIGONO",
  COPY_KEPT: "TRAMO_SE_QUEDA",
  COPY_DROPPED: "TRAMO_SE_QUITA",
  ACCESS_POINT: "PUNTO_ACCESO",
  MANUAL_OLD: "TRAMO_A_REEMPLAZAR",
  MANUAL_CANDIDATE: "TRAMO_CANDIDATO_MANUAL",
  MANUAL_CHOSEN: "TRAMO_ELEGIDO",
  MANUAL_NEIGHBOUR: "TRAMO_VIEJO_VECINO",
  MANUAL_NEIGHBOUR_CHOSEN: "TRAMO_VIEJO_A_UNIR",
  EXISTING: "TRAMO_EXISTENTE",
  LOCALITY_CANDIDATE: "LOCALIDAD_CANDIDATA",
} as const;

/** Outline types drawn as the underlay of a comparison: thicker, so the outline over them stays visible. */
export const MAP_UNDERLAY_TYPES: readonly string[] = [MAP_ROLE_TYPE.OLD, MAP_SECTION_TYPE.OLD, MAP_SECTION_TYPE.COPY_DROPPED];

export const MAP_UNDERLAY_EXTRA_WEIGHT = 5;

/** Candidate outlines of one comparison (several old outlines competing for one new one), each in its own colour, in candidate order. */
export const MAP_CANDIDATE_TYPES = [
  "PADRON_CANDIDATO_1",
  "PADRON_CANDIDATO_2",
  "PADRON_CANDIDATO_3",
  "PADRON_CANDIDATO_4",
  "PADRON_CANDIDATO_5",
] as const;

/** Pieces of an ejes split drawn on one point map, in piece order; past the last colour the palette cycles and the labels tell the pieces apart. */
export const MAP_SPLIT_PIECE_TYPES = [
  "TRAMO_CANDIDATO_1",
  "TRAMO_CANDIDATO_2",
  "TRAMO_CANDIDATO_3",
  "TRAMO_CANDIDATO_4",
  "TRAMO_CANDIDATO_5",
  "TRAMO_CANDIDATO_6",
  "TRAMO_CANDIDATO_7",
  "TRAMO_CANDIDATO_8",
] as const;

/** The sections a manual choice picks, each in its own colour, and the access points that would go to each (same colour); a point sent to review is yellow. */
export const MAP_MANUAL_PIECE_TYPES = ["TRAMO_ELEGIDO_1", "TRAMO_ELEGIDO_2", "TRAMO_ELEGIDO_3", "TRAMO_ELEGIDO_4", "TRAMO_ELEGIDO_5", "TRAMO_ELEGIDO_6", "TRAMO_ELEGIDO_7", "TRAMO_ELEGIDO_8"] as const;
export const MAP_MANUAL_POINT_TYPES = ["PUNTO_A_TRAMO_1", "PUNTO_A_TRAMO_2", "PUNTO_A_TRAMO_3", "PUNTO_A_TRAMO_4", "PUNTO_A_TRAMO_5", "PUNTO_A_TRAMO_6", "PUNTO_A_TRAMO_7", "PUNTO_A_TRAMO_8"] as const;
export const MAP_MANUAL_POINT_REVIEW_TYPE = "PUNTO_A_REVISAR";
const MANUAL_PIECE_COLORS = ["#22c55e", "#3b82f6", "#a855f7", "#06b6d4", "#f97316", "#ec4899", "#84cc16", "#14b8a6"] as const;

/** Types drawn as points (a circle marker, not a line): the legend rings them in white like the marker. */
export const MAP_POINT_TYPES: readonly string[] = [MAP_SECTION_TYPE.ACCESS_POINT, ...MAP_MANUAL_POINT_TYPES, MAP_MANUAL_POINT_REVIEW_TYPE];

/** Outline types with their own stroke or fill: a department is a thin dashed outline without fill, a locality a translucent area. */
export const MAP_TYPE_LINE_STYLE: Record<string, MapTypeLineStyle | undefined> = {
  [MAP_SECTION_TYPE.LOCALITY]: { fillOpacity: 0.2 },
  [MAP_SECTION_TYPE.DEPARTMENT]: { weight: 1.5, dashArray: "6, 6", fillOpacity: 0 },
  [MAP_SECTION_TYPE.MANUAL_OLD]: { weight: 7 },
  [MAP_SECTION_TYPE.MANUAL_CANDIDATE]: { weight: 2 },
  [MAP_SECTION_TYPE.MANUAL_CHOSEN]: { weight: 6 },
  [MAP_SECTION_TYPE.MANUAL_NEIGHBOUR]: { weight: 3, dashArray: "6, 4" },
  [MAP_SECTION_TYPE.MANUAL_NEIGHBOUR_CHOSEN]: { weight: 6, dashArray: "10, 4" },
  [MAP_SECTION_TYPE.EXISTING]: { weight: 3, dashArray: "6, 4" },
  ...Object.fromEntries(MAP_MANUAL_PIECE_TYPES.map((type) => [type, { weight: 6 }])),
};

const CANDIDATE_COLORS = ["#f59e0b", "#a855f7", "#facc15", "#f97316", "#e879f9"] as const;

const SPLIT_PIECE_COLORS = ["#f97316", "#a855f7", "#facc15", "#ef4444", "#ec4899", "#22d3ee", "#84cc16", "#16a34a"] as const;

const recordOf = (types: readonly string[], valueOf: (index: number) => string): Record<string, string> =>
  Object.fromEntries(types.map((type, index) => [type, valueOf(index)]));

const DISCREPANCY_COLORS: Record<string, string> = {
  DB_FEATURE: "#00e5ff",
  FILE_FEATURE: "#ff0055",
  [MAP_ROLE_TYPE.OLD]: "#fb7185",
  [MAP_ROLE_TYPE.NEW]: "#34d399",
  [MAP_SECTION_TYPE.OLD]: "#1d4ed8",
  [MAP_SECTION_TYPE.NEW]: "#f97316",
  [MAP_SECTION_TYPE.URBAN_ZONE]: "#c026d3",
  [MAP_SECTION_TYPE.RURAL_ZONE]: "#92400e",
  [MAP_SECTION_TYPE.LOCALITY]: "#14b8a6",
  [MAP_SECTION_TYPE.DEPARTMENT]: "#94a3b8",
  ...recordOf(MAP_CANDIDATE_TYPES, (index) => CANDIDATE_COLORS[index]),
  ...recordOf(MAP_SPLIT_PIECE_TYPES, (index) => SPLIT_PIECE_COLORS[index]),
  [MAP_SECTION_TYPE.COPY_KEPT]: "#2563eb",
  [MAP_SECTION_TYPE.COPY_DROPPED]: "#dc2626",
  [MAP_SECTION_TYPE.ACCESS_POINT]: "#111827",
  [MAP_SECTION_TYPE.MANUAL_OLD]: "#ef4444",
  [MAP_SECTION_TYPE.MANUAL_CANDIDATE]: "#94a3b8",
  [MAP_SECTION_TYPE.MANUAL_CHOSEN]: "#22c55e",
  [MAP_SECTION_TYPE.MANUAL_NEIGHBOUR]: "#f59e0b",
  [MAP_SECTION_TYPE.MANUAL_NEIGHBOUR_CHOSEN]: "#ef4444",
  [MAP_SECTION_TYPE.EXISTING]: "#0ea5e9",
  [MAP_SECTION_TYPE.LOCALITY_CANDIDATE]: "#a3e635",
  ...recordOf(MAP_MANUAL_PIECE_TYPES, (index) => MANUAL_PIECE_COLORS[index]),
  ...recordOf(MAP_MANUAL_POINT_TYPES, (index) => MANUAL_PIECE_COLORS[index]),
  [MAP_MANUAL_POINT_REVIEW_TYPE]: "#facc15",
  [DiscrepancyType.GEOMETRY_MISMATCH]: "#ff0055",
  [DiscrepancyType.ATTRIBUTE_MISMATCH]: "#f59e0b",
  [DiscrepancyType.ONLY_IN_SHP]: "#a855f7",
  [DiscrepancyType.ONLY_IN_DB]: "#00e5ff",
  [DiscrepancyType.DUPLICATE_SUID]: "#f97316",
  [DiscrepancyType.NULL_SUID]: "#ef4444",
  [DiscrepancyType.MATCH]: "#10b981",
};

const DEFAULT_DISCREPANCY_COLOR = "#2563eb";

export function getDiscrepancyColor(type?: string): string {
  if (!type) return DEFAULT_DISCREPANCY_COLOR;
  return DISCREPANCY_COLORS[type] || DEFAULT_DISCREPANCY_COLOR;
}

const DISCREPANCY_LABELS: Record<string, string> = {
  DB_FEATURE: "Geometría Base de Datos (PostgreSQL)",
  FILE_FEATURE: "Geometría Archivo (Shapefile / CSV)",
  [MAP_ROLE_TYPE.OLD]: "Padrón anterior",
  [MAP_ROLE_TYPE.NEW]: "Padrón nuevo",
  [MAP_SECTION_TYPE.OLD]: "Tramo anterior",
  [MAP_SECTION_TYPE.NEW]: "Tramo nuevo",
  [MAP_SECTION_TYPE.URBAN_ZONE]: "Padrones urbanos cercanos",
  [MAP_SECTION_TYPE.RURAL_ZONE]: "Padrones rurales cercanos",
  [MAP_SECTION_TYPE.LOCALITY]: "Localidades que cruza el tramo",
  [MAP_SECTION_TYPE.DEPARTMENT]: "Departamento",
  ...recordOf(MAP_CANDIDATE_TYPES, (index) => `Candidato ${index + 1}`),
  ...recordOf(MAP_SPLIT_PIECE_TYPES, (index) => `Tramo candidato ${index + 1}`),
  [MAP_SECTION_TYPE.ACCESS_POINT]: "Puntos de acceso",
  [MAP_SECTION_TYPE.LOCALITY_CANDIDATE]: "Geometría candidata",
  [MAP_SECTION_TYPE.MANUAL_OLD]: "Tramo a reemplazar",
  [MAP_SECTION_TYPE.MANUAL_CANDIDATE]: "Tramo candidato",
  [MAP_SECTION_TYPE.MANUAL_CHOSEN]: "Tramo elegido",
  [MAP_SECTION_TYPE.MANUAL_NEIGHBOUR]: "Tramo viejo vecino",
  [MAP_SECTION_TYPE.MANUAL_NEIGHBOUR_CHOSEN]: "Tramo viejo a unir",
  [MAP_SECTION_TYPE.EXISTING]: "Tramo existente",
  ...recordOf(MAP_MANUAL_PIECE_TYPES, (index) => `Tramo elegido ${index + 1}`),
  ...recordOf(MAP_MANUAL_POINT_TYPES, (index) => `Puntos que irían al tramo ${index + 1}`),
  [MAP_MANUAL_POINT_REVIEW_TYPE]: "Puntos a revisar",
  [MAP_SECTION_TYPE.COPY_KEPT]: "Se queda",
  [MAP_SECTION_TYPE.COPY_DROPPED]: "Se quitaría",
  [DiscrepancyType.GEOMETRY_MISMATCH]: "Discrepancia Geométrica",
  [DiscrepancyType.ATTRIBUTE_MISMATCH]: "Discrepancia de Atributos",
  [DiscrepancyType.ONLY_IN_SHP]: "Solo en Archivo Fuente",
  [DiscrepancyType.ONLY_IN_DB]: "Solo en Base de Datos",
  [DiscrepancyType.DUPLICATE_SUID]: "SUID Duplicado",
  [DiscrepancyType.NULL_SUID]: "SUID Nulo / Vacío",
  [DiscrepancyType.MATCH]: "Coincidencia Exacta",
};

const DEFAULT_DISCREPANCY_LABEL = "Entidad Espacial";

export function getDiscrepancyLabel(type?: string): string {
  if (!type) return DEFAULT_DISCREPANCY_LABEL;
  return DISCREPANCY_LABELS[type] || DEFAULT_DISCREPANCY_LABEL;
}

export const MAP_MICRO_CHUNK_SIZE = 400;
export const MAP_FRAME_BUDGET_MS = 8;
export const MAX_MAP_PREVIEW_FEATURES = 150_000;
export const MAX_VIEWPORT_RENDER_FEATURES = 50_000;
export const VIEWPORT_INDEX_PADDING_RATIO = 1.0;
export const SPATIAL_INDEX_TARGET_FEATURES_PER_CELL = 32;
