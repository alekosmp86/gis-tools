import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal, q } from "../../shared/sqlFragments";
import {
  CANDIDATE_SOURCE,
  INE_FUENTE,
  LOCALIDAD_COLUMN,
  SOURCE_COLUMN,
  TERRITORIAL_UNIT_LOCALITY_NAME,
  type CandidateSource,
} from "../constants";
import { sridSupportedSql, targetShapeSql } from "./shapeSql";

const ALIAS = "u";
const WGS84_SRID = 4326;

/** A place that can be chosen as a code: where its id, code, name, department and geometry are, and which rows count. */
export interface CandidateSourceSpec {
  source: CandidateSource;
  layout: TableLayout;
  idColumn: string;
  codeColumn: string;
  nameColumn: string;
  departmentColumn: string;
  geometryColumn: string;
  /** The fuente a row takes from this candidate: INE's literal. */
  fuenteSql: string;
  scopeSql: string | null;
}

const ref = (layout: TableLayout, logical: string): string => `${ALIAS}.${physicalColumn(layout, logical)}`;

export const ineCandidateSourceOf = (units: TableLayout): CandidateSourceSpec => ({
  source: CANDIDATE_SOURCE.INE,
  layout: units,
  idColumn: LOCALIDAD_COLUMN.UT_ID,
  codeColumn: LOCALIDAD_COLUMN.UT_ISO_CODE,
  nameColumn: LOCALIDAD_COLUMN.UT_NAME,
  departmentColumn: SOURCE_COLUMN.INE_DEPARTMENT,
  geometryColumn: LOCALIDAD_COLUMN.GEOMETRY,
  fuenteSql: literal(INE_FUENTE),
  scopeSql: `${ref(units, LOCALIDAD_COLUMN.TUT_NAME)} = ${literal(TERRITORIAL_UNIT_LOCALITY_NAME)}`,
});

/** The FROM of a candidate source and the rows that can be chosen (a code, a geometry, the scope), with one more predicate. */
export function candidateRowsSql(spec: CandidateSourceSpec, predicate: string | null): string {
  const parts = [`${ref(spec.layout, spec.codeColumn)} IS NOT NULL`, `${ref(spec.layout, spec.geometryColumn)} IS NOT NULL`];
  if (spec.scopeSql !== null) parts.push(spec.scopeSql);
  if (predicate !== null) parts.push(predicate);
  return `FROM ${qualifiedName(spec.layout)} AS ${ALIAS} WHERE ${parts.join(" AND ")}`;
}

export const idPredicateOf = (spec: CandidateSourceSpec, idParameter: string): string =>
  `${ref(spec.layout, spec.idColumn)}::text = ${idParameter}::text`;

export const codeRefOf = (spec: CandidateSourceSpec): string => ref(spec.layout, spec.codeColumn);

/** Every chosen-code candidate of one source, for the picker. Nothing is deduplicated. */
export function buildCandidatesSql(spec: CandidateSourceSpec): string {
  return [
    `SELECT ${ref(spec.layout, spec.idColumn)}::text AS ${q("id")}`,
    `, ${ref(spec.layout, spec.codeColumn)}::text AS ${q("code")}`,
    `, ${ref(spec.layout, spec.nameColumn)}::text AS ${q("name")}`,
    `, ${ref(spec.layout, spec.departmentColumn)}::text AS ${q("department")}`,
    candidateRowsSql(spec, null),
    `ORDER BY ${q("name")}, ${q("id")}`,
  ].join(" ");
}

/** One candidate by id ($1): its code and name, and whether its SRID can be transformed. No row when it does not exist. */
export function buildCandidateEntryCheckSql(spec: CandidateSourceSpec): string {
  const geometry = ref(spec.layout, spec.geometryColumn);
  return [
    `SELECT ${ref(spec.layout, spec.codeColumn)}::text AS ${q("code")}`,
    `, ${ref(spec.layout, spec.nameColumn)}::text AS ${q("name")}`,
    `, ${sridSupportedSql(geometry)} AS ${q("supported")}`,
    candidateRowsSql(spec, idPredicateOf(spec, "$1")),
    "LIMIT 1",
  ].join(" ");
}

/** The candidate geometry in WGS84 by id ($1), as GeoJSON. No row when the candidate does not exist. */
export function buildCandidateGeometrySql(spec: CandidateSourceSpec): string {
  return [
    `SELECT ST_AsGeoJSON(ST_Transform(${ref(spec.layout, spec.geometryColumn)}, ${WGS84_SRID}))::json AS ${q("geojson")}`,
    candidateRowsSql(spec, idPredicateOf(spec, "$1")),
    "LIMIT 1",
  ].join(" ");
}

/**
 * The values a geometria row takes from one candidate, in the order (oficial, fuente, codigo_fuente, nombre_fuente, fuente_ref,
 * geometry, date_update, origen): one row, the first candidate of the predicate by name and id. $1 is the target SRID.
 */
export function candidateValuesSql(
  spec: CandidateSourceSpec,
  predicate: string,
  origenSql: string,
  fuenteSql: string = spec.fuenteSql
): string {
  const geometry = ref(spec.layout, spec.geometryColumn);
  return [
    `SELECT false, ${fuenteSql}, ${ref(spec.layout, spec.codeColumn)}, ${ref(spec.layout, spec.nameColumn)}`,
    `, ${ref(spec.layout, spec.idColumn)}::text, ${targetShapeSql(geometry, sridSupportedSql(geometry))}, CURRENT_DATE, ${origenSql}`,
    candidateRowsSql(spec, predicate),
    `ORDER BY ${ref(spec.layout, spec.nameColumn)}, ${ref(spec.layout, spec.idColumn)} LIMIT 1`,
  ].join(" ");
}
