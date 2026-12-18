import { SAMPLE_LIMIT } from "../../shared/limits";
import { plural } from "../../shared/text";
import type { GeometriaListRef, LocalidadNameRef } from "../types";

export interface RowFact {
  oficial: boolean;
  fuente: string | null;
  codigoFuente: string | null;
  fuenteRef: string | null;
  hasShape: boolean;
}

/** The official match: its id in the source, the code and name there, and whether its shape equals the stored one. */
export interface OfficialFact {
  id: string;
  codigo: string;
  nombre: string | null;
  fuente: string | null;
  supported: boolean;
  sameShape: boolean;
}

/** An INE unit that fills a row which has a code and no shape. */
export interface FillFact {
  id: string;
  supported: boolean;
}

export interface LocalidadFacts {
  code: string;
  name: string | null;
  nameAlias: string | null;
  row: RowFact;
  official: OfficialFact | null;
  fillIne: FillFact | null;
}

export interface UnsupportedCodes {
  official: string[];
  fill: string[];
}

export interface UnmappedAnalysis {
  finalRows: number;
  newOfficial: GeometriaListRef[];
  changedOfficial: GeometriaListRef[];
  replaced: GeometriaListRef[];
  withoutShape: GeometriaListRef[];
  fillIne: GeometriaListRef[];
  noSource: GeometriaListRef[];
  eligible: LocalidadNameRef[];
  officialCodes: string[];
  unsupported: UnsupportedCodes;
}

const emptyAnalysis = (finalRows: number): UnmappedAnalysis => ({
  finalRows,
  newOfficial: [],
  changedOfficial: [],
  replaced: [],
  withoutShape: [],
  fillIne: [],
  noSource: [],
  eligible: [],
  officialCodes: [],
  unsupported: { official: [], fill: [] },
});

const sourceDetailOf = (source: OfficialFact): string => `${source.fuente ?? "sin fuente"} · código ${source.codigo}`;

const listRefOf = (fact: LocalidadFacts, detail: string | null): GeometriaListRef => ({
  code: fact.code,
  name: fact.name,
  detail,
});

/** A source change is needed when the row points at another source row, or its shape differs from the official one. */
const isChangedBy = (row: RowFact, official: OfficialFact): boolean => row.fuenteRef !== official.id || !official.sameShape;

/** LG-8: one row of the analysis per code and class. Read-only; each list is what its write will touch. */
export function classifyGeometria(facts: readonly LocalidadFacts[]): UnmappedAnalysis {
  const analysis = emptyAnalysis(facts.length);
  for (const fact of facts) placeFact(analysis, fact);
  analysis.eligible = analysis.withoutShape.map((ref) => ({ code: ref.code, name: ref.name }));
  return analysis;
}

function placeFact(analysis: UnmappedAnalysis, fact: LocalidadFacts): void {
  if (fact.official !== null) analysis.officialCodes.push(fact.code);
  if (fact.official !== null) placeOfficialMatch(analysis, fact, fact.row, fact.official);
  else placeWithoutOfficial(analysis, fact, fact.row);
}

/** LG-11: an official match replaces a non-official row, and sets a shape on a row that has none. */
function placeOfficialMatch(analysis: UnmappedAnalysis, fact: LocalidadFacts, row: RowFact, official: OfficialFact): void {
  if (row.oficial) {
    if (!isChangedBy(row, official)) return;
    analysis.changedOfficial.push(listRefOf(fact, sourceDetailOf(official)));
    noteUnsupported(analysis.unsupported.official, fact.code, official.supported);
    return;
  }
  if (row.hasShape) {
    analysis.replaced.push(listRefOf(fact, `antes: ${row.fuente ?? "sin fuente"}`));
  } else {
    analysis.newOfficial.push(listRefOf(fact, sourceDetailOf(official)));
  }
  noteUnsupported(analysis.unsupported.official, fact.code, official.supported);
}

/** No official match: a row without a shape is either listed (no code) or filled from its INE unit. Shapes already there stay. */
function placeWithoutOfficial(analysis: UnmappedAnalysis, fact: LocalidadFacts, row: RowFact): void {
  if (row.oficial || row.hasShape) return;
  if (row.codigoFuente === null) {
    analysis.withoutShape.push(listRefOf(fact, null));
    return;
  }
  placeFill(analysis, fact, row);
}

/** A row with a code and no shape: INE fills it, and a list keeps the codes no unit can shape. */
function placeFill(analysis: UnmappedAnalysis, fact: LocalidadFacts, row: RowFact): void {
  const detail = `código ${row.codigoFuente ?? ""}`;
  if (fact.fillIne !== null) {
    analysis.fillIne.push(listRefOf(fact, detail));
    noteUnsupported(analysis.unsupported.fill, fact.code, fact.fillIne.supported);
    return;
  }
  analysis.noSource.push(listRefOf(fact, detail));
}

function noteUnsupported(codes: string[], code: string, supported: boolean): void {
  if (!supported) codes.push(code);
}

export const listedCodesOf = (codes: readonly string[]): string => {
  const shown = codes.slice(0, SAMPLE_LIMIT).join(", ");
  return codes.length > SAMPLE_LIMIT ? `${shown} y ${codes.length - SAMPLE_LIMIT} más` : shown;
};

/** A geometry whose SRID cannot be transformed blocks the run: its rows would be written without a shape. */
export function unsupportedBlockersOf(unsupported: UnsupportedCodes): string[] {
  const blockers: string[] = [];
  if (unsupported.official.length > 0) {
    blockers.push(
      `${plural(unsupported.official.length, "geometría oficial tiene", "geometrías oficiales tienen")} SRID 0 o desconocido y no se puede transformar: ${listedCodesOf(unsupported.official)}.`
    );
  }
  if (unsupported.fill.length > 0) {
    blockers.push(
      `${plural(unsupported.fill.length, "geometría que completaría una fila tiene", "geometrías que completarían filas tienen")} SRID 0 o desconocido y no se puede transformar: ${listedCodesOf(unsupported.fill)}.`
    );
  }
  return blockers;
}
