import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { SQL_PREAMBLE } from "../../actualizar-padron/services/revertBackup";
import type { RunSession } from "../../cargar-padrones/types";
import { writeRevertFile, type RevertTally, type TableRevertBackup } from "../../shared/revertBackup";
import { LOCALIDADES_REVERT_LABEL, LOCALIDAD_REVERT_COLUMNS } from "../constants";
import { buildChangedRevertLinesSql } from "../domain/revertSql";
import { buildRevertDeleteInsertedSql, buildRevertRestoreLinesSql } from "../domain/unmappedRevertSql";

interface RevertCodes {
  inserted: readonly string[];
  restored: readonly string[];
}

/** One generator for both stages: DELETE of the codes the run inserted, then one restore line per row it changed. */
async function* revertLinesOf(
  session: RunSession,
  table: TableLayout,
  codes: RevertCodes,
  restoreSql: string,
  tally: RevertTally
): AsyncGenerator<string> {
  for (const line of SQL_PREAMBLE) yield `${line}\n`;
  yield "BEGIN;\n";
  if (codes.inserted.length > 0) {
    const deleted = await session.query(buildRevertDeleteInsertedSql(table), [codes.inserted]);
    yield `${String(deleted.rows[0]?.line)}\n`;
    tally.rows += codes.inserted.length;
  }
  if (codes.restored.length > 0) {
    const restored = await session.query(restoreSql, [codes.restored]);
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
  const revertCodes: RevertCodes = { inserted: codes.inserted, restored: codes.changed };
  const expectedRows = codes.inserted.length + codes.changed.length;
  const restoreSql = buildChangedRevertLinesSql(final, LOCALIDAD_REVERT_COLUMNS);
  return writeRevertFile(
    LOCALIDADES_REVERT_LABEL,
    final,
    expectedRows,
    (tally) => revertLinesOf(session, final, revertCodes, restoreSql, tally),
    now
  );
}

/** Before the first write of stage 2: removes the codes the run inserts and restores the geometry the run filled. */
export function writeSinMapeoRevertBackup(
  session: RunSession,
  sinMapeo: TableLayout,
  codes: { inserted: readonly string[]; filled: readonly string[] },
  now: Date = new Date()
): Promise<TableRevertBackup> {
  const revertCodes: RevertCodes = { inserted: codes.inserted, restored: codes.filled };
  const expectedRows = codes.inserted.length + codes.filled.length;
  const restoreSql = buildRevertRestoreLinesSql(sinMapeo);
  return writeRevertFile(
    LOCALIDADES_REVERT_LABEL,
    sinMapeo,
    expectedRows,
    (tally) => revertLinesOf(session, sinMapeo, revertCodes, restoreSql, tally),
    now
  );
}
