import type { StepTimer } from "../../cargar-padrones/services/runSteps";
import type { RunSession } from "../../cargar-padrones/types";
import { numberOf } from "../../shared/rowMapping";
import type { TableRevertBackup } from "../../shared/revertBackup";
import { throwIfIssues } from "../../shared/preflightAsserts";
import { runTransaction, type TransactionMessages } from "../../shared/transaction";
import { LOCALIDADES_STEP } from "../constants";
import {
  buildAnalyzeFinalSql,
  buildFillSql,
  buildLockShapesSql,
  buildShapeTotalsSql,
  buildShapeWriteSql,
  buildUpdateOfficialSql,
} from "../domain/geometriaWriteSql";
import { buildOfficialMatchesSql } from "../domain/officialRules";
import type { UnmappedAnalysis } from "../domain/unmappedClassify";
import type { AppliedLocalidadChoice, LocalidadChoice, LocalidadesMdmUnmappedParams, LocalidadNameRef } from "../types";
import { readUnmappedSnapshot } from "./unmappedAnalysis";
import { applyChoices } from "./unmappedChoices";
import type { UnmappedResolved } from "./unmappedResolve";
import { snapshotShapeRows, writeShapeRevertBackup } from "./revertBackup";
import type { ShapeOutcome, ShapeWrite } from "./unmappedShapes";
import { assertWrittenCount, writtenCount } from "./writeCounts";

const UNMAPPED_TRANSACTION: TransactionMessages = {
  jobLabel: "carga de geometrías de localidades MDM",
  untouched: "La tabla de localidades MDM no fue modificada.",
  unverified: "No se pudo revertir la transacción: verifique la tabla de localidades MDM.",
};

interface UnmappedRunInput {
  params: LocalidadesMdmUnmappedParams;
  resolved: UnmappedResolved;
  timer: StepTimer;
}

export interface ShapeTotals {
  rows: number;
  withoutShape: number;
}

export interface UnmappedWrites {
  updated: number;
  shapeWritten: number;
  filledIne: number;
  choicesApplied: AppliedLocalidadChoice[];
}

export interface UnmappedBody {
  analysis: UnmappedAnalysis;
  shapes: ShapeOutcome;
  blockers: string[];
  totals: ShapeTotals;
  writes: UnmappedWrites;
  revertBackup?: TableRevertBackup;
}

export interface UnmappedOutcome extends UnmappedBody {
  targetModified: boolean;
  outcomeUnknown: boolean;
}

const NO_WRITES: UnmappedWrites = { updated: 0, shapeWritten: 0, filledIne: 0, choicesApplied: [] };

/** The official match, as the CTE of the writes: the rule function of LG-9. */
interface MatchSources {
  official: string;
}

const codesOf = (refs: readonly LocalidadNameRef[]): string[] => refs.map((ref) => ref.code);

/** Every code the run writes: all of them exist before the run, so the revert restores each one. */
function touchedCodesOf(analysis: UnmappedAnalysis, choices: readonly LocalidadChoice[], shapes: ShapeOutcome): string[] {
  return [
    ...new Set([
      ...codesOf(analysis.newOfficial),
      ...codesOf(analysis.changedOfficial),
      ...codesOf(analysis.replaced),
      ...codesOf(analysis.fillIne),
      ...choices.map((choice) => choice.code),
      ...shapes.writes.map((write) => write.code),
    ]),
  ];
}

async function readTotals(session: RunSession, resolved: UnmappedResolved): Promise<ShapeTotals> {
  const result = await session.query(buildShapeTotalsSql(resolved.final));
  return { rows: numberOf(result.rows[0]?.rows), withoutShape: numberOf(result.rows[0]?.withoutShape) };
}

async function writeRevertFor(
  session: RunSession,
  input: UnmappedRunInput,
  touched: readonly string[]
): Promise<TableRevertBackup | undefined> {
  if (touched.length === 0) return input.timer.run(LOCALIDADES_STEP.BACKUP, async () => undefined);
  return input.timer.run(LOCALIDADES_STEP.BACKUP, () => writeShapeRevertBackup(session, input.resolved.final, touched));
}

/** One write that must touch exactly the rows the analysis classified: a count mismatch rolls the transaction back. */
async function countedWrite(
  session: RunSession,
  write: { label: string; expected: number; sql: string; alias: string; params: unknown[] }
): Promise<number> {
  const written = await writtenCount(session, write.sql, write.alias, write.params);
  assertWrittenCount(write.label, written, write.expected);
  return written;
}

/** LG-11: the official match writes the new, changed and replaced rows. */
async function updateRows(
  session: RunSession,
  input: UnmappedRunInput,
  analysis: UnmappedAnalysis,
  sources: MatchSources
): Promise<number> {
  const { resolved, timer } = input;
  const srid = resolved.geometriaSrid;
  const officialCodes = [...analysis.newOfficial, ...analysis.changedOfficial, ...analysis.replaced];
  return timer.run(LOCALIDADES_STEP.UPDATE_GEOMETRIA, async () => {
    return countedWrite(session, {
      label: "Las geometrías oficiales",
      expected: officialCodes.length,
      sql: buildUpdateOfficialSql(resolved.final, sources.official),
      alias: "updated",
      params: [srid, codesOf(officialCodes)],
    });
  });
}

async function applyChoicesStep(
  session: RunSession,
  input: UnmappedRunInput,
  analysis: UnmappedAnalysis
): Promise<AppliedLocalidadChoice[]> {
  const { params, resolved, timer } = input;
  if (params.choices.length === 0) return [];
  const names = new Map(analysis.eligible.map((ref) => [ref.code, ref.name] as const));
  const applied = await timer.run(LOCALIDADES_STEP.APPLY_CHOICES, () => applyChoices(session, resolved, params.choices, names));
  assertWrittenCount("Los códigos elegidos", applied.length, params.choices.length);
  return applied;
}

/** LG-19: the accepted shapefile features, written inside the run with the same count check. */
async function writeShapes(session: RunSession, input: UnmappedRunInput, writes: readonly ShapeWrite[]): Promise<number> {
  const { resolved, params, timer } = input;
  if (writes.length === 0 || params.shapes === null) return 0;
  const shapes = params.shapes;
  return timer.run(LOCALIDADES_STEP.UPDATE_GEOMETRIA, () =>
    countedWrite(session, {
      label: "Las formas del archivo",
      expected: writes.length,
      sql: buildShapeWriteSql(resolved.final),
      alias: "updated",
      params: [resolved.geometriaSrid, JSON.stringify(writes), shapes.srid, shapes.label],
    })
  );
}

/** LG-12: fills the shape of the rows with a code and no shape from their INE unit. */
async function fillRows(
  session: RunSession,
  input: UnmappedRunInput,
  analysis: UnmappedAnalysis
): Promise<Pick<UnmappedWrites, "filledIne">> {
  const { resolved, timer } = input;
  const srid = resolved.geometriaSrid;
  const filledIne = await timer.run(LOCALIDADES_STEP.FILL_INE, () =>
    countedWrite(session, {
      label: "Las geometrías desde INE",
      expected: analysis.fillIne.length,
      sql: buildFillSql(resolved.final, resolved.candidates.ine),
      alias: "updated",
      params: [srid, codesOf(analysis.fillIne)],
    })
  );
  return { filledIne };
}

/** LG-12: updates, chosen codes and fills, in that order, each checked against the analysis. */
async function writeRows(session: RunSession, input: UnmappedRunInput, analysis: UnmappedAnalysis, shapes: ShapeOutcome): Promise<UnmappedWrites> {
  const { resolved } = input;
  const sources: MatchSources = { official: buildOfficialMatchesSql(resolved.final, resolved.units) };
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await, react-doctor/async-parallel
  const updated = await updateRows(session, input, analysis, sources);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await, react-doctor/async-parallel
  const shapeWritten = await writeShapes(session, input, shapes.writes);
  const choicesApplied = await applyChoicesStep(session, input, analysis);
  const fills = await fillRows(session, input, analysis);
  return { updated, shapeWritten, choicesApplied, ...fills };
}

async function writeBody(session: RunSession, input: UnmappedRunInput): Promise<UnmappedBody> {
  const { resolved, timer } = input;
  await timer.run(LOCALIDADES_STEP.LOCK_GEOMETRIA, () => session.query(buildLockShapesSql(resolved.final)));
  const snapshot = await timer.run(LOCALIDADES_STEP.CLASSIFY, () =>
    readUnmappedSnapshot(session, resolved, input.params.choices, input.params.shapes)
  );
  throwIfIssues(snapshot.blockers);
  const touched = touchedCodesOf(snapshot.analysis, input.params.choices, snapshot.shapes);
  if (touched.length > 0) await snapshotShapeRows(session, resolved.final, touched);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const writes = await writeRows(session, input, snapshot.analysis, snapshot.shapes);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const revertBackup = await writeRevertFor(session, input, touched);
  const totals = await readTotals(session, resolved);
  await timer.run(LOCALIDADES_STEP.ANALYZE, () => session.query(buildAnalyzeFinalSql(resolved.final)));
  return { analysis: snapshot.analysis, shapes: snapshot.shapes, blockers: [], totals, writes, revertBackup };
}

async function analysisBody(session: RunSession, input: UnmappedRunInput): Promise<UnmappedBody> {
  const snapshot = await input.timer.run(LOCALIDADES_STEP.CLASSIFY, () =>
    readUnmappedSnapshot(session, input.resolved, input.params.choices, input.params.shapes)
  );
  return {
    analysis: snapshot.analysis,
    shapes: snapshot.shapes,
    blockers: snapshot.blockers,
    totals: await readTotals(session, input.resolved),
    writes: NO_WRITES,
  };
}

/** Dry run: a read-only transaction. Real run: lock, classify, stop on blockers, snapshot, writes, revert file, all or nothing. */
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
