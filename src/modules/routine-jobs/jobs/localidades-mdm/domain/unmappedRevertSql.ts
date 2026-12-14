import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal, q } from "../../shared/sqlFragments";
import { LOCALIDAD_COLUMN } from "../constants";

/** One DELETE for the codes a run inserted. Written to the revert file only: the job never runs it. */
export function buildRevertDeleteInsertedSql(table: TableLayout): string {
  const template = literal("DELETE FROM %s WHERE %s IN (%s);");
  const element = literal("%L");
  return [
    `SELECT format(${template}, ${literal(qualifiedName(table))}, ${literal(physicalColumn(table, LOCALIDAD_COLUMN.CODE))},`,
    `string_agg(format(${element}, "code"), ', ' ORDER BY "code")) AS ${q("line")}`,
    `FROM unnest($1::text[]) AS "code"`,
  ].join(" ");
}

/** One UPDATE per row a stage-2 run filled: the geometry and fuente_geometria it had before the run. */
export function buildRevertRestoreLinesSql(sinMapeo: TableLayout): string {
  const geometry = physicalColumn(sinMapeo, LOCALIDAD_COLUMN.GEOMETRY);
  const fuente = physicalColumn(sinMapeo, LOCALIDAD_COLUMN.FUENTE_GEOMETRIA);
  const code = physicalColumn(sinMapeo, LOCALIDAD_COLUMN.CODE);
  const template = `UPDATE %s SET (${geometry}, ${fuente}) = (%L, %L) WHERE ${code} = %L;`;
  return [
    `SELECT format(${literal(template)}, ${literal(qualifiedName(sinMapeo))}, ${geometry}, ${fuente}, ${code}) AS ${q("line")}`,
    `FROM ${qualifiedName(sinMapeo)}`,
    `WHERE ${code} = ANY($1::text[])`,
    `ORDER BY ${code}`,
  ].join(" ");
}
