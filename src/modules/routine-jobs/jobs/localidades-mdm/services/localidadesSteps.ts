import type { StepTimer } from "../../cargar-padrones/services/runSteps";
import type { RunSession } from "../../cargar-padrones/types";
import { numberOf, textOf } from "../../shared/rowMapping";
import { writeTableRevertBackup, type TableRevertBackup } from "../../shared/revertBackup";
import { runTransaction, type TransactionMessages } from "../../shared/transaction";
import { LOCALIDADES_REVERT_LABEL, LOCALIDAD_DATA_COLUMNS, LOCALIDADES_STEP, type LocalidadDataColumn } from "../constants";
import { classifyLocalidades } from "../domain/classify";
import {
  buildAnalyzeTableSql,
  buildCurrentRowsSql,
  buildDeleteStagingSql,
  buildInsertNewFinalSql,
  buildInsertStagingSql,
  buildLockFinalSql,
  buildStagingCountSql,
  buildUpdateChangedFinalSql,
} from "../domain/replaceSql";
import type { LocalidadAnalysis, LocalidadRecord, LocalidadesMdmCatalogParams } from "../types";
import { writeFinalRevertBackup } from "./revertBackup";
import { assertWrittenCount, writtenCount } from "./writeCounts";
import type { LocalidadesResolved } from "./resolveLayouts";

const LOCALIDADES_TRANSACTION: TransactionMessages = {
  jobLabel: "carga de localidades MDM",
  untouched: "La tabla final de localidades MDM no fue modificada.",
  unverified: "No se pudo revertir la transacción: verifique la tabla final de localidades MDM.",
};

export interface LocalidadesRunInput {
  params: LocalidadesMdmCatalogParams;
  resolved: LocalidadesResolved;
  records: readonly LocalidadRecord[];
  timer: StepTimer;
}

export interface LocalidadesBody {
  analysis: LocalidadAnalysis;
  stagingRowsBefore: number;
  stagingInserted: number;
  inserted: number;
  updated: number;
  stagingBackup?: TableRevertBackup;
  finalBackup?: TableRevertBackup;
}

const recordOfRow = (row: Record<string, unknown>): LocalidadRecord =>
  Object.fromEntries(LOCALIDAD_DATA_COLUMNS.map((column: LocalidadDataColumn) => [column, textOf(row[column])])) as LocalidadRecord;

async function readCurrentRecords(session: RunSession, resolved: LocalidadesResolved): Promise<LocalidadRecord[]> {
  const result = await session.query(buildCurrentRowsSql(resolved.final));
  return result.rows.map(recordOfRow);
}

async function readStagingRows(session: RunSession, resolved: LocalidadesResolved): Promise<number> {
  const result = await session.query(buildStagingCountSql(resolved.staging.layout));
  return numberOf(result.rows[0]?.rows);
}

async function readComparison(
  session: RunSession,
  input: LocalidadesRunInput
): Promise<{ analysis: LocalidadAnalysis; stagingRowsBefore: number }> {
  return input.timer.run(LOCALIDADES_STEP.COMPARE, async () => {
    // One pg client: reads are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    const current = await readCurrentRecords(session, input.resolved);
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    const stagingRowsBefore = await readStagingRows(session, input.resolved);
    return { analysis: classifyLocalidades(current, input.records), stagingRowsBefore };
  });
}

async function writeRevertBackups(
  session: RunSession,
  resolved: LocalidadesResolved,
  analysis: LocalidadAnalysis,
  stagingRowsBefore: number
): Promise<Pick<LocalidadesBody, "stagingBackup" | "finalBackup">> {
  const stagingBackup = await writeTableRevertBackup(
    session,
    { ...resolved.staging.layout, catalog: resolved.staging.catalog },
    stagingRowsBefore,
    LOCALIDADES_REVERT_LABEL
  );
  const finalCodes = {
    inserted: analysis.newCodes.map((reference) => reference.code),
    changed: analysis.changed.map((change) => change.code),
  };
  if (finalCodes.inserted.length === 0 && finalCodes.changed.length === 0) return { stagingBackup };
  const finalBackup = await writeFinalRevertBackup(session, resolved.final, finalCodes);
  return { stagingBackup, finalBackup };
}

async function replaceStaging(session: RunSession, resolved: LocalidadesResolved, records: readonly LocalidadRecord[]): Promise<number> {
  await session.query(buildDeleteStagingSql(resolved.staging.layout));
  const result = await session.query(buildInsertStagingSql(resolved.staging.layout), [JSON.stringify(records)]);
  return numberOf(result.rows[0]?.inserted);
}

async function analyzeTables(session: RunSession, resolved: LocalidadesResolved): Promise<void> {
  await session.query(buildAnalyzeTableSql(resolved.staging.layout));
  await session.query(buildAnalyzeTableSql(resolved.final));
}

async function writeBody(session: RunSession, input: LocalidadesRunInput): Promise<LocalidadesBody> {
  const { resolved, records, timer } = input;
  await timer.run(LOCALIDADES_STEP.LOCK, () => session.query(buildLockFinalSql(resolved.final)));
  const { analysis, stagingRowsBefore } = await readComparison(session, input);
  const backups = await timer.run(LOCALIDADES_STEP.BACKUP, () =>
    writeRevertBackups(session, resolved, analysis, stagingRowsBefore)
  );
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const stagingInserted = await timer.run(LOCALIDADES_STEP.STAGING, () => replaceStaging(session, resolved, records));
  assertWrittenCount("Las filas de staging", stagingInserted, records.length);
  const inserted = await timer.run(LOCALIDADES_STEP.INSERT, () =>
    writtenCount(session, buildInsertNewFinalSql(resolved.staging.layout, resolved.final), "inserted")
  );
  assertWrittenCount("Las localidades nuevas", inserted, analysis.newCodes.length);
  const updated = await timer.run(LOCALIDADES_STEP.UPDATE, () =>
    writtenCount(session, buildUpdateChangedFinalSql(resolved.staging.layout, resolved.final), "updated")
  );
  assertWrittenCount("Las localidades cambiadas", updated, analysis.changed.length);
  await timer.run(LOCALIDADES_STEP.ANALYZE, () => analyzeTables(session, resolved));
  return { analysis, stagingRowsBefore, stagingInserted, inserted, updated, ...backups };
}

async function analysisBody(session: RunSession, input: LocalidadesRunInput): Promise<LocalidadesBody> {
  const { analysis, stagingRowsBefore } = await readComparison(session, input);
  return { analysis, stagingRowsBefore, stagingInserted: 0, inserted: 0, updated: 0 };
}

export interface LocalidadesOutcome extends LocalidadesBody {
  targetModified: boolean;
  outcomeUnknown: boolean;
  commitError?: string;
}

export async function runLocalidadesTransaction(session: RunSession, input: LocalidadesRunInput): Promise<LocalidadesOutcome> {
  const { params, timer } = input;
  const outcome = await runTransaction(
    session,
    {
      dryRun: params.dryRun,
      readOnly: params.dryRun,
      secret: params.config.password,
      timer,
      steps: { commit: LOCALIDADES_STEP.COMMIT, rollback: LOCALIDADES_STEP.COMMIT },
      messages: LOCALIDADES_TRANSACTION,
    },
    () => (params.dryRun ? analysisBody(session, input) : writeBody(session, input))
  );
  return {
    ...outcome.body,
    targetModified: outcome.targetsModified,
    outcomeUnknown: outcome.outcomeUnknown,
    commitError: outcome.commitError,
  };
}
