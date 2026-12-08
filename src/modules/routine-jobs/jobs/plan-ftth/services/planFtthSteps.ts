import { fetchCatalogColumns } from "@/core/services/server/tableCatalog/tableCatalog";
import { buildAnalyzeStatement } from "@/core/services/sqlStatements";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import type { StepTimer } from "../../cargar-padrones/services/runSteps";
import type { RunSession } from "../../cargar-padrones/types";
import { numberOf } from "../../shared/rowMapping";
import { writeTableRevertBackup, type TableRevertBackup } from "../../shared/revertBackup";
import { PLAN_FTTH_REVERT_LABEL, PLAN_FTTH_STEP } from "../constants";
import {
  buildCreateTableSql,
  buildDeleteSql,
  buildInsertSql,
  buildInvalidGeometrySql,
  buildLockSql,
} from "../domain/tableSql";
import type { PlanFtthRow } from "../types";

export interface PlanFtthWriteInput {
  target: TableLayout;
  year: string;
  dryRun: boolean;
  rows: readonly PlanFtthRow[];
  rowsBefore: number;
  tableExists: boolean;
}

export interface PlanFtthWriteOutcome {
  inserted: number;
  backup?: TableRevertBackup;
}

const payloadOf = (rows: readonly PlanFtthRow[]): string => JSON.stringify(rows);

export async function invalidGeometryIssuesOf(session: RunSession, rows: readonly PlanFtthRow[]): Promise<string[]> {
  const result = await session.query(buildInvalidGeometrySql(), [payloadOf(rows)]);
  return result.rows.map((row) => `El placemark "${String(row.conca)}" no tiene una geometría válida: ${String(row.reason)}.`);
}

async function runInOrder(session: RunSession, statements: readonly string[]): Promise<void> {
  for (const statement of statements) {
    // One pg client: DDL statements are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    await session.query(statement);
  }
}

async function insertedCountOf(session: RunSession, target: TableLayout, rows: readonly PlanFtthRow[]): Promise<number> {
  const result = await session.query(buildInsertSql(target), [payloadOf(rows)]);
  return numberOf(result.rows[0]?.inserted);
}

function assertInsertedMatches(inserted: number, expected: number): void {
  if (inserted !== expected) {
    throw new Error(`Las filas insertadas (${inserted}) no coinciden con los placemarks (${expected}).`);
  }
}

export async function writePlanFtth(
  session: RunSession,
  input: PlanFtthWriteInput,
  timer: StepTimer
): Promise<PlanFtthWriteOutcome> {
  const { target, year, dryRun, rows, rowsBefore, tableExists } = input;
  await timer.run(PLAN_FTTH_STEP.PREPARE_TABLE, async () => {
    if (tableExists) await session.query(buildLockSql(target));
    else await runInOrder(session, buildCreateTableSql(target, year));
  });
  const catalog = await fetchCatalogColumns(session, target.schema, target.table);
  const backup = dryRun
    ? undefined
    : await timer.run(PLAN_FTTH_STEP.BACKUP, () =>
        writeTableRevertBackup(session, { ...target, catalog }, rowsBefore, PLAN_FTTH_REVERT_LABEL)
      );
  await timer.run(PLAN_FTTH_STEP.DELETE, () => session.query(buildDeleteSql(target)));
  const inserted = await timer.run(PLAN_FTTH_STEP.INSERT, () => insertedCountOf(session, target, rows));
  assertInsertedMatches(inserted, rows.length);
  await timer.run(PLAN_FTTH_STEP.ANALYZE, () => session.query(buildAnalyzeStatement(target.schema, target.table)));
  return { inserted, backup };
}
