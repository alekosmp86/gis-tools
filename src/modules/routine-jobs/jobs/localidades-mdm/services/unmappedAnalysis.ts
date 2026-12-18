import type { RunSession } from "../../cargar-padrones/types";
import { textOf } from "../../shared/rowMapping";
import { choiceCodeBlockersOf, choiceOfficialBlockersOf } from "../domain/choices";
import { buildFactsSql } from "../domain/factsSql";
import type { ShapeLocality } from "../domain/shapeMatch";
import {
  classifyGeometria,
  unsupportedBlockersOf,
  type FillFact,
  type LocalidadFacts,
  type OfficialFact,
  type RowFact,
  type UnmappedAnalysis,
} from "../domain/unmappedClassify";
import type { LocalidadChoice, LocalidadNameRef, ShapeUpload } from "../types";
import { chosenEntryBlockersOf } from "./unmappedChoices";
import { shapeLayoutsOf, type UnmappedResolved } from "./unmappedResolve";
import { shapeOutcomeOf, type ShapeOutcome } from "./unmappedShapes";

export interface UnmappedSnapshot {
  analysis: UnmappedAnalysis;
  blockers: string[];
  shapes: ShapeOutcome;
}

const SRID_KNOWN_SQL = "SELECT EXISTS (SELECT 1 FROM spatial_ref_sys AS s WHERE s.srid = $1::integer) AS known";

type Row = Record<string, unknown>;

const rowFactOf = (row: Row): RowFact => ({
  oficial: row.oficial === true,
  fuente: textOf(row.fuente),
  codigoFuente: textOf(row.codigo_fuente),
  fuenteRef: textOf(row.fuente_ref),
  hasShape: row.has_shape === true,
});

const officialFactOf = (row: Row): OfficialFact | null => {
  const id = textOf(row.official_id);
  if (id === null) return null;
  return {
    id,
    codigo: textOf(row.official_codigo) ?? "",
    nombre: textOf(row.official_nombre),
    fuente: textOf(row.official_fuente),
    supported: row.official_supported === true,
    sameShape: row.official_same_shape === true,
  };
};

const fillFactOf = (row: Row): FillFact | null => {
  const id = textOf(row.ine_id);
  return id === null ? null : { id, supported: row.ine_supported === true };
};

function factsOf(row: Row): LocalidadFacts {
  return {
    code: textOf(row.code) ?? "",
    name: textOf(row.name),
    nameAlias: textOf(row.name_alias),
    row: rowFactOf(row),
    official: officialFactOf(row),
    fillIne: fillFactOf(row),
  };
}

async function readFacts(session: RunSession, resolved: UnmappedResolved): Promise<LocalidadFacts[]> {
  const result = await session.query(buildFactsSql(shapeLayoutsOf(resolved)), [resolved.geometriaSrid]);
  return result.rows.map(factsOf);
}

/** LG-8: the read-only classification of the MDM codes against the official rule. */
async function readUnmappedAnalysis(session: RunSession, resolved: UnmappedResolved): Promise<UnmappedAnalysis> {
  return classifyGeometria(await readFacts(session, resolved));
}

const shapeLocalityOf = (fact: LocalidadFacts): ShapeLocality => ({
  code: fact.code,
  nameAlias: fact.nameAlias,
  hasShape: fact.row.hasShape,
  oficial: fact.row.oficial,
  hasOfficialMatch: fact.official !== null,
});

/** Every code this run writes from the rule, the fills and the choices: a shapefile feature may not touch one of them. */
const runCodesOf = (analysis: UnmappedAnalysis, choices: readonly LocalidadChoice[]): Set<string> =>
  new Set([
    ...[
      ...analysis.newOfficial,
      ...analysis.changedOfficial,
      ...analysis.replaced,
      ...analysis.fillIne,
    ].map((ref) => ref.code),
    ...choices.map((choice) => choice.code),
  ]);

/** LG-19: a shapefile that writes needs an SRID the database knows. */
async function shapeSridBlockersOf(session: RunSession, shapes: ShapeOutcome, srid: number | null): Promise<string[]> {
  if (shapes.writes.length === 0 || srid === null) return [];
  const result = await session.query(SRID_KNOWN_SQL, [srid]);
  return result.rows[0]?.known === true ? [] : [`El SRID ${srid} del archivo de forma no existe en la base: no se puede transformar.`];
}

/** LG-8, LG-13 and LG-19: the analysis, the shapefile matches and the blockers. Nothing is written. */
export async function readUnmappedSnapshot(
  session: RunSession,
  resolved: UnmappedResolved,
  choices: readonly LocalidadChoice[],
  shapes: ShapeUpload | null
): Promise<UnmappedSnapshot> {
  const facts = await readFacts(session, resolved);
  const analysis = classifyGeometria(facts);
  const officialCodes = new Set(analysis.officialCodes);
  const eligibleCodes = new Set(analysis.eligible.map((ref: LocalidadNameRef) => ref.code));
  const notOfficial = choices.filter((choice) => !officialCodes.has(choice.code));
  const shapeOutcome = shapeOutcomeOf(shapes, facts.map(shapeLocalityOf), runCodesOf(analysis, choices));
  const blockers = [
    ...unsupportedBlockersOf(analysis.unsupported),
    ...choiceOfficialBlockersOf(choices, officialCodes),
    ...choiceCodeBlockersOf(notOfficial, eligibleCodes),
    ...(await chosenEntryBlockersOf(session, resolved, notOfficial)),
    ...shapeOutcome.blockers,
    ...(await shapeSridBlockersOf(session, shapeOutcome, shapes?.srid ?? null)),
  ];
  return { analysis, blockers, shapes: shapeOutcome };
}

/** LG-25: the rows the picker offers: rows without shape and without a code, after the official rule. */
export async function readEligibleRows(session: RunSession, resolved: UnmappedResolved): Promise<LocalidadNameRef[]> {
  return (await readUnmappedAnalysis(session, resolved)).eligible;
}
