import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { SQL_PREAMBLE } from "../../actualizar-padron/services/revertBackup";
import type { RunSession } from "../../cargar-padrones/types";
import { writeRevertFile, type RevertTally, type TableRevertBackup } from "../../shared/revertBackup";
import { LOCALIDADES_REVERT_LABEL, LOCALIDAD_REVERT_COLUMNS } from "../constants";
import {
  buildChangedRevertLinesSql,
  buildCreatePreviousRowsSql,
  buildFillPreviousRowsSql,
  buildRevertDeleteInsertedSql,
  buildRevertGuardedRestoreSql,
} from "../domain/revertSql";

/** One restore statement, its parameters and how many rows it is expected to restore. */
interface RestorePass {
  sql: string;
  params: unknown[];
  size: number;
}

/** One generator for stage 1: DELETE of the codes the run inserted, then each restore pass, one line per row it restores. */
async function* revertLinesOf(
  session: RunSession,
  table: TableLayout,
  inserted: readonly string[],
  passes: readonly RestorePass[],
  tally: RevertTally
): AsyncGenerator<string> {
  for (const line of SQL_PREAMBLE) yield `${line}\n`;
  yield "BEGIN;\n";
  if (inserted.length > 0) {
    const deleted = await session.query(buildRevertDeleteInsertedSql(table), [inserted]);
    yield `${String(deleted.rows[0]?.line)}\n`;
    tally.rows += inserted.length;
  }
  for (const pass of passes) {
    if (pass.size === 0) continue;
    const restored = await session.query(pass.sql, pass.params);
    for (const row of restored.rows) {
      yield `${String(row.line)}\n`;
      tally.rows += 1;
    }
  }
  yield "COMMIT;\n";
}

/** Before the first write of stage 1: removes the codes the run inserts and restores the changed rows' previous values. */
export function writeFinalRevertBackup(
  session: RunSession,
  final: TableLayout,
  codes: { inserted: readonly string[]; changed: readonly string[] },
  now: Date = new Date()
): Promise<TableRevertBackup> {
  const passes: RestorePass[] = [
    { sql: buildChangedRevertLinesSql(final, LOCALIDAD_REVERT_COLUMNS), params: [codes.changed], size: codes.changed.length },
  ];
  const expectedRows = codes.inserted.length + codes.changed.length;
  return writeRevertFile(
    LOCALIDADES_REVERT_LABEL,
    final,
    expectedRows,
    (tally) => revertLinesOf(session, final, codes.inserted, passes, tally),
    now
  );
}

/**
 * Copies the shape columns of the rows a stage-Geometrías run touches into a temporary table before its first write. The revert
 * reads the previous values from it; the table is dropped at COMMIT, so nothing is left behind after a rollback.
 */
export async function snapshotShapeRows(session: RunSession, final: TableLayout, touched: readonly string[]): Promise<void> {
  await session.query(buildCreatePreviousRowsSql(final));
  await session.query(buildFillPreviousRowsSql(final), [touched]);
}

/**
 * Stage Geometrías, written after the writes and before COMMIT: each touched row is restored to its previous shape only while its
 * origen, fuente_ref, fuente and codigo_fuente still match what the run wrote. Nothing is deleted.
 */
export function writeShapeRevertBackup(
  session: RunSession,
  final: TableLayout,
  touched: readonly string[],
  now: Date = new Date()
): Promise<TableRevertBackup> {
  return writeRevertFile(
    LOCALIDADES_REVERT_LABEL,
    final,
    touched.length,
    (tally) => shapeRevertLinesOf(session, final, touched.length, tally),
    now
  );
}

async function* shapeRevertLinesOf(
  session: RunSession,
  final: TableLayout,
  touchedCount: number,
  tally: RevertTally
): AsyncGenerator<string> {
  for (const line of SQL_PREAMBLE) yield `${line}\n`;
  yield "BEGIN;\n";
  if (touchedCount > 0) {
    const restored = await session.query(buildRevertGuardedRestoreSql(final));
    for (const row of restored.rows) {
      yield `${String(row.line)}\n`;
      tally.rows += 1;
    }
  }
  yield "COMMIT;\n";
}
