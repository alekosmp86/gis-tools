import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal, q } from "../../shared/sqlFragments";
import { LOCALIDAD_COLUMN, SHAPE_COLUMNS } from "../constants";

/** One DELETE for the codes a catalog run inserted. Written to the revert file only: the job never runs it. */
export function buildRevertDeleteInsertedSql(table: TableLayout): string {
  const template = literal("DELETE FROM %s WHERE %s IN (%s);");
  const element = literal("%L");
  return [
    `SELECT format(${template}, ${literal(qualifiedName(table))}, ${literal(physicalColumn(table, LOCALIDAD_COLUMN.CODE))},`,
    `string_agg(format(${element}, "code"), ', ' ORDER BY "code")) AS ${q("line")}`,
    `FROM unnest($1::text[]) AS "code"`,
  ].join(" ");
}

/** One UPDATE per changed code with its previous values; format() quotes every value and the qualified name on the server. */
export function buildChangedRevertLinesSql(final: TableLayout, columns: readonly string[]): string {
  const names = columns.map((column) => physicalColumn(final, column));
  const codeColumn = physicalColumn(final, LOCALIDAD_COLUMN.CODE);
  const template = `UPDATE %s SET (${names.join(", ")}) = (${names.map(() => "%L").join(", ")}) WHERE ${codeColumn} = %L;`;
  return [
    `SELECT format(${literal(template)}, ${[literal(qualifiedName(final)), ...names, codeColumn].join(", ")}) AS ${q("line")}`,
    `FROM ${qualifiedName(final)}`,
    `WHERE ${codeColumn} = ANY($1::text[])`,
    `ORDER BY ${codeColumn}`,
  ].join(" ");
}

/** The temporary copy of the rows a stage-Geometrías run touches, taken before its writes and dropped at COMMIT. */
const PREVIOUS_ROWS_TABLE = "localidades_mdm_previo";

export const buildCreatePreviousRowsSql = (final: TableLayout): string =>
  `CREATE TEMP TABLE ${PREVIOUS_ROWS_TABLE} (LIKE ${qualifiedName(final)}) ON COMMIT DROP`;

/** $1 is the list of codes the run touches. */
export const buildFillPreviousRowsSql = (final: TableLayout): string =>
  `INSERT INTO ${PREVIOUS_ROWS_TABLE} SELECT * FROM ${qualifiedName(final)} WHERE ${physicalColumn(final, LOCALIDAD_COLUMN.CODE)} = ANY($1::text[])`;

/** The columns a revert compares with the row's state after the run: a row a person changed later is left alone. */
const GUARD_COLUMNS: readonly string[] = [
  LOCALIDAD_COLUMN.ORIGEN,
  LOCALIDAD_COLUMN.FUENTE_REF,
  LOCALIDAD_COLUMN.FUENTE,
  LOCALIDAD_COLUMN.CODIGO_FUENTE,
];

/**
 * One UPDATE per touched code: its previous shape columns from the temporary copy, applied only while the row still has the state
 * the run left it in (origen, fuente_ref, fuente, codigo_fuente). A later change survives the revert.
 */
export function buildRevertGuardedRestoreSql(final: TableLayout): string {
  const restored = SHAPE_COLUMNS.map((logical) => physicalColumn(final, logical));
  const [origen, fuenteRef, fuente, codigo] = GUARD_COLUMNS.map((logical) => physicalColumn(final, logical));
  const code = physicalColumn(final, LOCALIDAD_COLUMN.CODE);
  const template = [
    `UPDATE %s SET (${restored.join(", ")}) = (${restored.map(() => "%L").join(", ")})`,
    `WHERE ${code} = %L AND ${origen} IS NOT DISTINCT FROM %L AND ${fuenteRef} IS NOT DISTINCT FROM %L`,
    `AND ${fuente} IS NOT DISTINCT FROM %L AND ${codigo} IS NOT DISTINCT FROM %L;`,
  ].join(" ");
  const values = [...restored.map((column) => `p.${column}`), `p.${code}`, `g.${origen}`, `g.${fuenteRef}`, `g.${fuente}`, `g.${codigo}`];
  return [
    `SELECT format(${literal(template)}, ${[literal(qualifiedName(final)), ...values].join(", ")}) AS ${q("line")}`,
    `FROM ${PREVIOUS_ROWS_TABLE} AS p JOIN ${qualifiedName(final)} AS g ON g.${code} = p.${code}`,
    `ORDER BY p.${code}`,
  ].join(" ");
}
