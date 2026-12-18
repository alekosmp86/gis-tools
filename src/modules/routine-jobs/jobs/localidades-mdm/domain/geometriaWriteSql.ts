import { buildAnalyzeStatement } from "@/core/services/sqlStatements";
import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal, q } from "../../shared/sqlFragments";
import { LOCALIDAD_COLUMN, ORIGEN_VALUE, SHAPE_COLUMNS } from "../constants";
import { candidateRowsSql, candidateValuesSql, codeRefOf, idPredicateOf, type CandidateSourceSpec } from "./candidateSql";

const FINAL_ALIAS = "f";
const SHAPE_ALIAS = "s";
const MATCH_ALIAS = "m";
const OFFICIAL_CTE = "official";

/** The values a match writes, in SHAPE_COLUMNS order: oficial, fuente, codigo_fuente, nombre_fuente, fuente_ref, geometry, date, origen. */
interface MatchValues {
  oficial: string;
  fuente: string;
  codigo: string;
  nombre: string;
  ref: string;
}

const OFFICIAL_VALUES: MatchValues = {
  oficial: "true",
  fuente: `${MATCH_ALIAS}.unit_type`,
  codigo: `${MATCH_ALIAS}.ut_iso_code`,
  nombre: `${MATCH_ALIAS}.ut_name`,
  ref: `${MATCH_ALIAS}.ut_id::text`,
};

const matchExpressionsOf = (values: MatchValues): string[] => [
  values.oficial,
  values.fuente,
  values.codigo,
  values.nombre,
  values.ref,
  `${MATCH_ALIAS}.shape`,
  "CURRENT_DATE",
  literal(ORIGEN_VALUE.AUTOMATICO),
];

const targetsOf = (final: TableLayout, logicals: readonly string[]): string =>
  logicals.map((logical) => physicalColumn(final, logical)).join(", ");

const finalRef = (final: TableLayout, logical: string): string => `${FINAL_ALIAS}.${physicalColumn(final, logical)}`;

/** A write that reports its row count under `alias`, after the CTEs it reads. */
function countedWriteSql(ctes: readonly string[], write: string, alias: string): string {
  return `WITH ${[...ctes, `${q("written")} AS (${write} RETURNING 1)`].join(", ")} SELECT count(*) AS ${q(alias)} FROM ${q("written")}`;
}

export const buildLockShapesSql = (final: TableLayout): string =>
  `LOCK TABLE ${qualifiedName(final)} IN SHARE ROW EXCLUSIVE MODE`;

/** LG-8/LG-11/LG-12: writes the shape columns of the codes the official rule matches. $1 is the target SRID, $2 the list of codes. */
export function buildUpdateOfficialSql(final: TableLayout, matchesSql: string): string {
  const cte = `${q(OFFICIAL_CTE)} AS (${matchesSql})`;
  const values = matchExpressionsOf(OFFICIAL_VALUES);
  const write = [
    `UPDATE ${qualifiedName(final)} AS ${FINAL_ALIAS} SET (${targetsOf(final, SHAPE_COLUMNS)})`,
    `= (${values.join(", ")})`,
    `FROM ${q(OFFICIAL_CTE)} AS ${MATCH_ALIAS}`,
    `WHERE ${finalRef(final, LOCALIDAD_COLUMN.CODE)} = ${MATCH_ALIAS}.code AND ${finalRef(final, LOCALIDAD_COLUMN.CODE)} = ANY($2::text[])`,
  ].join(" ");
  return countedWriteSql([cte], write, "updated");
}

/** LG-12: fills the shape of rows that have a code and no shape, from one source ($2 is the list of codes). Keeps origen and an existing fuente. */
export function buildFillSql(final: TableLayout, spec: CandidateSourceSpec): string {
  const codigo = finalRef(final, LOCALIDAD_COLUMN.CODIGO_FUENTE);
  const predicate = `${codeRefOf(spec)} = ${codigo}`;
  const fuente = `COALESCE(${finalRef(final, LOCALIDAD_COLUMN.FUENTE)}, ${spec.fuenteSql})`;
  const write = [
    `UPDATE ${qualifiedName(final)} AS ${FINAL_ALIAS} SET (${targetsOf(final, SHAPE_COLUMNS)})`,
    `= (${candidateValuesSql(spec, predicate, finalRef(final, LOCALIDAD_COLUMN.ORIGEN), fuente)})`,
    `WHERE ${finalRef(final, LOCALIDAD_COLUMN.GEOMETRY)} IS NULL AND ${finalRef(final, LOCALIDAD_COLUMN.CODE)} = ANY($2::text[])`,
    `AND EXISTS (SELECT 1 ${candidateRowsSql(spec, predicate)})`,
  ].join(" ");
  return countedWriteSql([], write, "updated");
}

/** LG-13: a chosen candidate sets its row as manual (no shape and no code yet): $1 SRID, $2 the candidate id, $3 the code. */
export function buildApplyChoiceSql(final: TableLayout, spec: CandidateSourceSpec): string {
  const byId = idPredicateOf(spec, "$2");
  return [
    `UPDATE ${qualifiedName(final)} AS ${FINAL_ALIAS} SET (${targetsOf(final, SHAPE_COLUMNS)})`,
    `= (${candidateValuesSql(spec, byId, literal(ORIGEN_VALUE.MANUAL))})`,
    `WHERE ${finalRef(final, LOCALIDAD_COLUMN.CODE)} = $3::text AND ${finalRef(final, LOCALIDAD_COLUMN.GEOMETRY)} IS NULL`,
    `AND ${finalRef(final, LOCALIDAD_COLUMN.CODIGO_FUENTE)} IS NULL AND EXISTS (SELECT 1 ${candidateRowsSql(spec, byId)})`,
    `RETURNING ${finalRef(final, LOCALIDAD_COLUMN.CODE)} AS ${q("code")}`,
    `, ${finalRef(final, LOCALIDAD_COLUMN.CODIGO_FUENTE)} AS ${q("chosenCode")}`,
    `, ${finalRef(final, LOCALIDAD_COLUMN.NOMBRE_FUENTE)} AS ${q("chosenName")}`,
  ].join(" ");
}

/** The row count of the table and the rows without a shape. */
export const buildShapeTotalsSql = (final: TableLayout): string =>
  [
    `SELECT count(*) AS ${q("rows")}`,
    `, count(*) FILTER (WHERE ${physicalColumn(final, LOCALIDAD_COLUMN.GEOMETRY)} IS NULL) AS ${q("withoutShape")}`,
    `FROM ${qualifiedName(final)}`,
  ].join(" ");

/**
 * LG-19: writes the accepted shapefile features, one per locality. $1 target SRID, $2 the JSON records (code, codigo, nombre, fill,
 * geometry as GeoJSON text), $3 the SRID of the features, $4 the source label. An official row is never overwritten.
 */
export function buildShapeWriteSql(final: TableLayout): string {
  const values = [
    "false",
    `CASE WHEN ${SHAPE_ALIAS}.fill THEN COALESCE(${finalRef(final, LOCALIDAD_COLUMN.FUENTE)}, $4::text) ELSE $4::text END`,
    `${SHAPE_ALIAS}.codigo`,
    `${SHAPE_ALIAS}.nombre`,
    "NULL",
    `ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(${SHAPE_ALIAS}.geometry), $3::integer), $1::integer)), 3))`,
    "CURRENT_DATE",
    literal(ORIGEN_VALUE.MANUAL),
  ];
  const write = [
    `UPDATE ${qualifiedName(final)} AS ${FINAL_ALIAS} SET (${targetsOf(final, SHAPE_COLUMNS)})`,
    `= (${values.join(", ")})`,
    `FROM jsonb_to_recordset($2::jsonb) AS ${SHAPE_ALIAS}(code text, codigo text, nombre text, fill boolean, geometry text)`,
    `WHERE ${finalRef(final, LOCALIDAD_COLUMN.CODE)} = ${SHAPE_ALIAS}.code AND ${finalRef(final, LOCALIDAD_COLUMN.OFICIAL)} IS NOT TRUE`,
  ].join(" ");
  return countedWriteSql([], write, "updated");
}

export const buildAnalyzeFinalSql = (final: TableLayout): string => buildAnalyzeStatement(final.schema, final.table);
