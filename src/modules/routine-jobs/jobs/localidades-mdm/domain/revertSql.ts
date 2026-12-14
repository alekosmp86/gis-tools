import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal, q } from "../../shared/sqlFragments";
import { LOCALIDAD_COLUMN } from "../constants";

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
