import type { DbColumnMetadata } from "@/core/types/db";
import { qualifiedName, type TableLayout } from "../actualizar-padron/domain/layouts";
import { literal, q } from "./sqlFragments";

const REVERT_CURSOR_ALIAS = "cursor";
const REVERT_LINE_ALIAS = "line";

export interface RevertTarget extends TableLayout {
  catalog: DbColumnMetadata[];
}

export const REVERT_ROW_COLUMNS = { CURSOR: REVERT_CURSOR_ALIAS, LINE: REVERT_LINE_ALIAS } as const;

export const revertColumnsOf = (target: RevertTarget): string[] => target.catalog.map((entry) => entry.column_name);

export const buildRevertHeadSql = (target: RevertTarget): string[] => [
  "BEGIN;",
  `DELETE FROM ${qualifiedName(target)};`,
];

export const buildRevertInsertHead = (target: RevertTarget): string =>
  `INSERT INTO ${qualifiedName(target)} (${revertColumnsOf(target).map(q).join(", ")}) OVERRIDING SYSTEM VALUE VALUES`;

export const REVERT_TAIL_SQL = "COMMIT;";

/** Pages by ctid inside the locked transaction: every value is quoted by format(%L) on the server, so the file never rebuilds literals in code. */
export function buildRevertPageSql(target: RevertTarget, pageSize: number, afterCursor: boolean): string {
  const columns = revertColumnsOf(target);
  const template = `(${columns.map(() => "%L").join(", ")})`;
  const args = columns.map(q).join(", ");
  return [
    `SELECT ctid::text AS ${q(REVERT_CURSOR_ALIAS)}, format(${literal(template)}, ${args}) AS ${q(REVERT_LINE_ALIAS)}`,
    `FROM ${qualifiedName(target)}`,
    afterCursor ? "WHERE ctid > $1::tid" : "",
    `ORDER BY ctid LIMIT ${pageSize}`,
  ]
    .filter((part) => part !== "")
    .join(" ");
}
