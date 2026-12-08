import type { PlanFtthRow } from "../types";
import {
  PLAN_FTTH_COLUMN,
  PLAN_FTTH_RGN_PREFIX,
  PLAN_FTTH_RNG_PREFIX,
  PLAN_FTTH_TEXT_LIMITS,
} from "../constants";
import type { KmlGeometry, KmlPlacemark } from "./kmlReader";

export interface PlanFtthLoad {
  rows: PlanFtthRow[];
  warnings: string[];
  blockers: string[];
}

interface PlacemarkLoad {
  row?: PlanFtthRow;
  warnings: string[];
  blockers: string[];
}

const NAME_PART_COUNT = 3;
const MIN_RING_POINTS = 4;
const MAX_LONGITUDE = 180;
const MAX_LATITUDE = 90;
const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const characterCount = (value: string): number => Array.from(value).length;

const fixRgnPrefix = (text: string): string =>
  text.startsWith(PLAN_FTTH_RGN_PREFIX) ? `${PLAN_FTTH_RNG_PREFIX}${text.slice(PLAN_FTTH_RGN_PREFIX.length)}` : text;

function parsePosition(token: string): number[] {
  const values = token.split(",");
  if (values.length < 2 || values.length > 3 || !values.every((value) => NUMBER_PATTERN.test(value))) {
    throw new Error(`las coordenadas no son numéricas: ${token}`);
  }
  const [longitude, latitude] = values.map(Number);
  if (Math.abs(longitude) > MAX_LONGITUDE || Math.abs(latitude) > MAX_LATITUDE) {
    throw new Error(`las coordenadas están fuera del rango lon/lat: ${token}`);
  }
  return [longitude, latitude];
}

function parseRing(raw: string): number[][] {
  const positions = raw
    .split(/\s+/)
    .filter((token) => token !== "")
    .map(parsePosition);
  if (positions.length < MIN_RING_POINTS) {
    throw new Error(`un anillo tiene ${positions.length} puntos y necesita al menos ${MIN_RING_POINTS}`);
  }
  const first = positions[0];
  const last = positions[positions.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw new Error("un anillo no está cerrado: el primer y el último punto deben ser iguales");
  }
  return positions;
}

function ringsOf(geometry: KmlGeometry, label: string, blockers: string[]): number[][][] | undefined {
  if (geometry.kind === "unsupported") {
    blockers.push(`${label}: ${geometry.reason}.`);
    return undefined;
  }
  try {
    return geometry.rings.map(parseRing);
  } catch (error: unknown) {
    blockers.push(`${label}: ${messageOf(error)}.`);
    return undefined;
  }
}

function lengthBlockersOf(label: string, values: Readonly<Record<string, string | null>>): string[] {
  return Object.entries(PLAN_FTTH_TEXT_LIMITS).flatMap(([column, limit]) => {
    const length = characterCount(values[column] ?? "");
    return length > limit ? [`${label}: ${column} tiene ${length} caracteres y el máximo es ${limit}.`] : [];
  });
}

function loadOf(placemark: KmlPlacemark, index: number, year: string): PlacemarkLoad {
  const name = (placemark.name ?? "").trim();
  const label = name === "" ? `El placemark ${index + 1} (sin nombre)` : `El placemark "${name}"`;
  const parts = name.split("|").map((part) => part.trim());
  const blockers: string[] = [];
  const namePartsValid = parts.length === NAME_PART_COUNT && parts.every((part) => part !== "");
  if (!namePartsValid) {
    blockers.push(`${label}: el nombre debe tener tres partes no vacías separadas por "|" (edificio|cable|cd_zona).`);
  }
  const rings = ringsOf(placemark.geometry, label, blockers);
  if (!namePartsValid || rings === undefined) return { warnings: [], blockers };

  const [edificio, cable, cdZona] = parts;
  const loadedEdificio = fixRgnPrefix(edificio);
  const row: PlanFtthRow = {
    conca: [loadedEdificio, cable, cdZona].join("|"),
    edificio: loadedEdificio,
    cable,
    cd_zona: cdZona,
    plan: year,
    fuente_geom: (placemark.description ?? "").trim().toUpperCase() || null,
    geom: { type: "Polygon", coordinates: rings },
  };
  const warnings =
    loadedEdificio === edificio ? [] : [`${label}: el edificio ${edificio} se carga como ${loadedEdificio}.`];
  const lengthBlockers = lengthBlockersOf(label, {
    [PLAN_FTTH_COLUMN.CONCA]: row.conca,
    [PLAN_FTTH_COLUMN.EDIFICIO]: row.edificio,
    [PLAN_FTTH_COLUMN.CABLE]: row.cable,
    [PLAN_FTTH_COLUMN.CD_ZONA]: row.cd_zona,
    [PLAN_FTTH_COLUMN.PLAN]: row.plan,
    [PLAN_FTTH_COLUMN.FUENTE_GEOM]: row.fuente_geom,
  });
  if (lengthBlockers.length > 0) return { warnings, blockers: lengthBlockers };
  return { row, warnings, blockers: [] };
}

export function buildPlanFtthLoad(placemarks: readonly KmlPlacemark[], year: string): PlanFtthLoad {
  if (placemarks.length === 0) return { rows: [], warnings: [], blockers: ["El KML no tiene placemarks."] };
  const loads = placemarks.map((placemark, index) => loadOf(placemark, index, year));
  return {
    rows: loads.flatMap((load) => (load.row === undefined ? [] : [load.row])),
    warnings: loads.flatMap((load) => load.warnings),
    blockers: loads.flatMap((load) => load.blockers),
  };
}
