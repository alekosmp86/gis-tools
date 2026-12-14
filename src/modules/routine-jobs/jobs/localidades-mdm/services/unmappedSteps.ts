import type { StepTimer } from "../../cargar-padrones/services/runSteps";
import type { RunSession } from "../../cargar-padrones/types";
import type { TableRevertBackup } from "../../shared/revertBackup";
import { throwIfIssues } from "../../shared/preflightAsserts";
import { runTransaction, type TransactionMessages } from "../../shared/transaction";
import { LOCALIDADES_STEP } from "../constants";
import { withoutCodeOf, type UnmappedAnalysis } from "../domain/unmappedClassify";
import {
  buildAnalyzeSinMapeoSql,
  buildFillGeometrySql,
  buildInsertUnmappedSql,
  buildLockSinMapeoSql,
} from "../domain/unmappedSql";
import type { LocalidadesMdmUnmappedParams, LocalidadNameRef } from "../types";
import { readSinMapeoRows, readUnmappedSnapshot } from "./unmappedAnalysis";
import type { UnmappedResolved } from "./unmappedResolve";
import { writeSinMapeoRevertBackup } from "./revertBackup";
import { assertWrittenCount, writtenCount } from "./writeCounts";

const UNMAPPED_TRANSACTION: TransactionMessages = {
  jobLabel: "carga de localidades sin mapeo",
  untouched: "La tabla sin mapeo de localidades MDM no fue modificada.",
  unverified: "No se pudo revertir la transacción: verifique la tabla sin mapeo de localidades MDM.",
};

interface UnmappedRunInput {
  params: LocalidadesMdmUnmappedParams;
  resolved: UnmappedResolved;
  timer: StepTimer;
}

interface UnmappedBody {
  analysis: UnmappedAnalysis;
  sinMapeoRows: number;
  blockers: string[];
  inserted: number;
  filledIne: number;
  filledCorreo: number;
  withoutCode: LocalidadNameRef[];
  revertBackup?: TableRevertBackup;
}

export interface UnmappedOutcome extends UnmappedBody {
  targetModified: boolean;
  outcomeUnknown: boolean;
}

const codesOf = (refs: readonly LocalidadNameRef[]): string[] => refs.map((ref) => ref.code);

function hasWrites(analysis: UnmappedAnalysis): boolean {
  return analysis.newUnmapped.length > 0 || analysis.geometryIne.length > 0 || analysis.geometryCorreo.length > 0;
}

async function writeRevertFor(
  session: RunSession,
  resolved: UnmappedResolved,
  analysis: UnmappedAnalysis,
  timer: StepTimer
): Promise<TableRevertBackup | undefined> {
  if (!hasWrites(analysis)) return timer.run(LOCALIDADES_STEP.BACKUP, async () => undefined);
  return timer.run(LOCALIDADES_STEP.BACKUP, () =>
    writeSinMapeoRevertBackup(session, resolved.sinMapeo, {
      inserted: codesOf(analysis.newUnmapped),
      filled: [...codesOf(analysis.geometryIne), ...codesOf(analysis.geometryCorreo)],
    })
  );
}

async function writeSinMapeoRows(session: RunSession, resolved: UnmappedResolved, analysis: UnmappedAnalysis, timer: StepTimer) {
  const inserted = await timer.run(LOCALIDADES_STEP.INSERT_SIN_MAPEO, () =>
    writtenCount(session, buildInsertUnmappedSql(resolved.final, resolved.sinMapeo, resolved.views), "inserted")
  );
  assertWrittenCount("Las localidades sin mapeo", inserted, analysis.newUnmapped.length);
  const filledIne = await timer.run(LOCALIDADES_STEP.FILL_INE, () =>
    writtenCount(session, buildFillGeometrySql(resolved.sinMapeo, resolved.ine, resolved.sinMapeoSrid), "updated")
  );
  assertWrittenCount("Las geometrías desde INE", filledIne, analysis.geometryIne.length);
  const filledCorreo = await timer.run(LOCALIDADES_STEP.FILL_CORREO, () =>
    writtenCount(session, buildFillGeometrySql(resolved.sinMapeo, resolved.correo, resolved.sinMapeoSrid), "updated")
  );
  assertWrittenCount("Las geometrías desde Correo", filledCorreo, analysis.geometryCorreo.length);
  return { inserted, filledIne, filledCorreo };
}

async function writeBody(session: RunSession, input: UnmappedRunInput): Promise<UnmappedBody> {
  const { resolved, timer } = input;
  await timer.run(LOCALIDADES_STEP.LOCK_SIN_MAPEO, () => session.query(buildLockSinMapeoSql(resolved.sinMapeo)));
  const snapshot = await timer.run(LOCALIDADES_STEP.CLASSIFY, () => readUnmappedSnapshot(session, resolved));
  throwIfIssues(snapshot.blockers);
  const revertBackup = await writeRevertFor(session, resolved, snapshot.analysis, timer);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const written = await writeSinMapeoRows(session, resolved, snapshot.analysis, timer);
  const withoutCode = withoutCodeOf(await readSinMapeoRows(session, resolved.sinMapeo));
  await timer.run(LOCALIDADES_STEP.ANALYZE, () => session.query(buildAnalyzeSinMapeoSql(resolved.sinMapeo)));
  return { analysis: snapshot.analysis, sinMapeoRows: snapshot.sinMapeoRows, blockers: [], withoutCode, revertBackup, ...written };
}

async function analysisBody(session: RunSession, input: UnmappedRunInput): Promise<UnmappedBody> {
  const snapshot = await input.timer.run(LOCALIDADES_STEP.CLASSIFY, () => readUnmappedSnapshot(session, input.resolved));
  return {
    analysis: snapshot.analysis,
    sinMapeoRows: snapshot.sinMapeoRows,
    blockers: snapshot.blockers,
    withoutCode: snapshot.analysis.withoutCode,
    inserted: 0,
    filledIne: 0,
    filledCorreo: 0,
  };
}

/** Dry run: a read-only transaction. Real run: lock, classify, stop on blockers, revert backup, writes and counts, all or nothing. */
export async function runUnmappedTransaction(session: RunSession, input: UnmappedRunInput): Promise<UnmappedOutcome> {
  const { params, timer } = input;
  const outcome = await runTransaction(
    session,
    {
      dryRun: params.dryRun,
      readOnly: params.dryRun,
      secret: params.config.password,
      timer,
      steps: { commit: LOCALIDADES_STEP.COMMIT, rollback: LOCALIDADES_STEP.COMMIT },
      messages: UNMAPPED_TRANSACTION,
    },
    () => (params.dryRun ? analysisBody(session, input) : writeBody(session, input))
  );
  return { ...outcome.body, targetModified: outcome.targetsModified, outcomeUnknown: outcome.outcomeUnknown };
}
