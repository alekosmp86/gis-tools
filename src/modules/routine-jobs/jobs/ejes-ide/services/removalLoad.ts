import type { RunSession } from "../../cargar-padrones/types";
import { numberOf } from "../../shared/rowMapping";
import { buildAcceptedTablesSql, buildDropInvalidChoicesSql, buildDropInvalidTwinPicksSql, buildMissingAcceptedSql } from "../domain/acceptedSql";
import { buildDropTempSql, LOAD_TEMP } from "../domain/loadSelectionSql";
import { buildDeleteMastersSql, buildDeleteSectionsSql } from "../domain/loadWriteSql";
import type { EjesLoadPlan } from "../domain/loadMapping";
import {
  buildDeleteTableSql,
  buildHoldGroupCopiesSql,
  buildMergePlanSql,
  buildCountMissingTargetsSql,
  buildMissingTargetsTableSql,
  buildSkipMissingTargetsSql,
  buildMoveTableSql,
  buildPlainPlanSql,
  buildSkippedTableSql,
} from "../domain/removalPlanSql";
import { buildSplitFinalSql, buildSplitPlanSql } from "../domain/splitPlanSql";
import { INVALID_MANUAL_SPLIT_REFS_LIMIT } from "../constants";
import type { EjesAccepted, EjesAnalysis, EjesLayouts, EjesLoadContext } from "../types";
import {
  ANALYSIS_CHANGED_MESSAGE,
  assertWritten,
  manualSplitNotApplicableOf,
  moveTargetMissingOf,
  runInOrder,

  writtenBy,
} from "./writeStatements";

/** The accepted keys and choices become temp tables; every key must name a split, merge or plain removal of this transaction's analysis. */
export async function prepareAccepted(session: RunSession, accepted: EjesAccepted): Promise<void> {
  await runInOrder(session, buildAcceptedTablesSql(accepted));
  const missing = numberOf((await session.query(buildMissingAcceptedSql())).rows[0]?.missing);
  if (missing > 0) throw new Error(ANALYSIS_CHANGED_MESSAGE);
}

/** A pick that names no copy of the staging is dropped (ET-28), not aborted. Runs after `prepareAccepted`. */
export async function dropInvalidTwinPicks(session: RunSession, layouts: EjesLayouts): Promise<void> {
  await session.query(buildDropInvalidTwinPicksSql(layouts));
}

/** Fail closed (EJS-22): a manual split the analysis of this transaction ignores aborts the load before any write. Runs after the summary check. */
export function assertManualSplitsApply(analysis: EjesAnalysis): void {
  const refs = analysis.manualSplitsIgnored.slice(0, INVALID_MANUAL_SPLIT_REFS_LIMIT).map((split) => split.oldRef);
  if (refs.length > 0) throw new Error(manualSplitNotApplicableOf(refs));
}

/**
 * The plans count the kept copies of each new `reftramo` before the held groups' copies leave the selection. The merge and split plans
 * come before the plain plan, which reads them (a twin winner held as a piece or a merge `reftramo`), then the split points, the holds,
 * the delete list and the skipped list, which read them. Invalid choices are dropped before the split plan; a move target no section will hold skips its row (`skipMissingTargets`), before any write.
 */
export async function createRemovalPlans(session: RunSession, context: EjesLoadContext): Promise<void> {
  await runInOrder(session, [buildMergePlanSql(), buildDropInvalidChoicesSql(), buildSplitPlanSql(), buildPlainPlanSql()]);
  await runInOrder(session, finalTablesOf(context));
  await skipMissingTargets(session, context);
}

const finalTablesOf = (context: EjesLoadContext): string[] => [
  buildSplitFinalSql(context),
  buildHoldGroupCopiesSql(),
  buildMoveTableSql(),
  buildDeleteTableSql(context.layouts),
  buildSkippedTableSql(),
];

const REBUILT_TABLES = [LOAD_TEMP.SPLIT_FINAL, LOAD_TEMP.MOVE, LOAD_TEMP.DEL, LOAD_TEMP.SKIPPED];
const MAX_TARGET_PASSES = 5;

/**
 * A point move whose target `reftramo` no copy and no section holds would orphan the points: its split, merge or twin loser is skipped
 * (it stays as it is, `move_target_missing`) and the tables are rebuilt, until no move is left without a target. A renumber pair is held
 * and leaves the renumbered set. Runs before any write or backup.
 */
async function skipMissingTargets(session: RunSession, context: EjesLoadContext): Promise<void> {
  for (let pass = 0; ; pass += 1) {
    await runInOrder(session, [buildDropTempSql(LOAD_TEMP.MISSING_TARGET), buildMissingTargetsTableSql(context.layouts)]);
    if (numberOf((await session.query(buildCountMissingTargetsSql())).rows[0]?.missing) === 0) return;
    if (pass >= MAX_TARGET_PASSES) throw new Error(moveTargetMissingOf([]));
    await runInOrder(session, [...buildSkipMissingTargetsSql(), ...REBUILT_TABLES.map(buildDropTempSql), ...finalTablesOf(context)]);
  }
}

/** The sections of the applied merges, splits and removals go only after their points moved; their masters go after their sections. */
export async function writeRemovals(session: RunSession, context: EjesLoadContext, plan: EjesLoadPlan): Promise<void> {
  if (plan.counts.deleted === 0) return;
  assertWritten("los tramos quitados", await writtenBy(session, buildDeleteSectionsSql(context)), plan.counts.deleted);
  if (plan.deletedMasters === 0) return;
  // Ordered: the masters go after the sections that held them.
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  assertWritten("las direcciones maestras quitadas", await writtenBy(session, buildDeleteMastersSql(context)), plan.deletedMasters);
}
