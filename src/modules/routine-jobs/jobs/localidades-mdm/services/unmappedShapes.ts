import { plural } from "../../shared/text";
import { SHAPE_MATCH_CLASS, matchShapeFeatures, type ShapeFeatureRef, type ShapeLocality, type ShapeMatch } from "../domain/shapeMatch";
import { listedCodesOf } from "../domain/unmappedClassify";
import type { ShapeUpload } from "../types";

/** One accepted feature of the shapefile, written to the locality `code`. */
export interface ShapeWrite {
  code: string;
  codigo: string | null;
  nombre: string | null;
  fill: boolean;
  geometry: string;
}

export interface ShapeOutcome {
  matches: ShapeMatch[];
  writes: ShapeWrite[];
  blockers: string[];
}

const EMPTY_OUTCOME: ShapeOutcome = { matches: [], writes: [], blockers: [] };

const nonEmpty = (value: string | null): string | null => {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

/** LG-19: the matches of the upload and the blockers of the accepted ones. `runCodes` are the codes this run already writes. */
export function shapeOutcomeOf(
  shapes: ShapeUpload | null,
  localities: readonly ShapeLocality[],
  runCodes: ReadonlySet<string>
): ShapeOutcome {
  if (shapes === null) return EMPTY_OUTCOME;
  const features = new Map<number, ShapeFeatureRef>(shapes.features.map((feature) => [feature.line, feature] as const));
  const matches = matchShapeFeatures(shapes.features, localities, {
    byPrefix: shapes.codeAttribute,
    prefixSet: shapes.prefixAttribute,
  }).map((match) => ({
    ...match,
    clashes: match.code !== null && runCodes.has(match.code),
  }));
  const accepted = new Set(shapes.accepted);
  const acceptedMatches = matches.filter((match) => accepted.has(match.line));
  const blockers = blockersOf(acceptedMatches, shapes.label);
  const writes = acceptedMatches.flatMap((match): ShapeWrite[] => {
    const feature = features.get(match.line);
    if (feature === undefined || match.code === null || match.clashes) return [];
    if (match.cls !== SHAPE_MATCH_CLASS.FILL && match.cls !== SHAPE_MATCH_CLASS.UPDATE) return [];
    return [
      {
        code: match.code,
        codigo: nonEmpty(feature.code),
        nombre: nonEmpty(feature.name),
        fill: match.cls === SHAPE_MATCH_CLASS.FILL,
        geometry: JSON.stringify(feature.geometry),
      },
    ];
  });
  return { matches, writes: blockers.length > 0 ? [] : writes, blockers };
}

/** LG-11/LG-19: an accepted feature must be a fill or an update, usable, unique, and must not touch a code this run already writes. */
function blockersOf(accepted: readonly ShapeMatch[], label: string): string[] {
  const blockers: string[] = [];
  if (accepted.length > 0 && label.trim() === "") {
    blockers.push("Escriba el nombre de la fuente para cargar las formas del archivo.");
  }
  const official = accepted.filter((match) => match.cls === SHAPE_MATCH_CLASS.OFFICIAL);
  if (official.length > 0) {
    blockers.push(
      `${plural(official.length, "forma aceptada corresponde a una localidad con geometría oficial", "formas aceptadas corresponden a localidades con geometría oficial")}: ${listedCodesOf(official.map((match) => match.code ?? ""))}. Una forma de archivo no reemplaza una oficial.`
    );
  }
  const unmatched = accepted.filter(
    (match) => match.cls === SHAPE_MATCH_CLASS.UNMATCHED || match.cls === SHAPE_MATCH_CLASS.AMBIGUOUS
  );
  if (unmatched.length > 0) {
    blockers.push(
      `${plural(unmatched.length, "forma aceptada no tiene una localidad única", "formas aceptadas no tienen una localidad única")} (líneas ${listedCodesOf(unmatched.map((match) => String(match.line)))}). Quítelas de la selección.`
    );
  }
  const unusable = accepted.filter((match) => !match.usable);
  if (unusable.length > 0) {
    blockers.push(
      `${plural(unusable.length, "forma aceptada no tiene una geometría de polígono usable", "formas aceptadas no tienen una geometría de polígono usable")} (líneas ${listedCodesOf(unusable.map((match) => String(match.line)))}).`
    );
  }
  const clashing = accepted.filter((match) => match.clashes && match.code !== null).map((match) => match.code ?? "");
  if (clashing.length > 0) {
    blockers.push(
      `${plural(clashing.length, "localidad recibe ya otra geometría en esta carga", "localidades reciben ya otra geometría en esta carga")}: ${listedCodesOf(clashing)}. Quite la forma de archivo o la elección de esas localidades.`
    );
  }
  return blockers;
}
