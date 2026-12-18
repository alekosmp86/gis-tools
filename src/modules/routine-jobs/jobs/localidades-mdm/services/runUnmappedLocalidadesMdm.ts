import { createStepTimer, type StepTimer } from "../../cargar-padrones/services/runSteps";
import type { RunDeps, RunProgress, RunSession } from "../../cargar-padrones/types";
import { DETAIL_LIST_LIMIT } from "../../shared/limits";
import { assertConfirmedOrDryRun, throwIfIssues } from "../../shared/preflightAsserts";
import { withRunSession } from "../../shared/transaction";
import {
  LOCALIDADES_MDM_STAGE,
  LOCALIDADES_STEP,
  LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE,
  UNMAPPED_LIST_KEY,
  UNMAPPED_TABLE_ROLES,
} from "../constants";
import type { UnmappedAnalysis } from "../domain/unmappedClassify";
import { SHAPE_MATCH_CLASS, type ShapeMatch } from "../domain/shapeMatch";
import { plannedLocalidadesMdmStepLabels } from "../domain/plannedSteps";
import { assertDistinctLocalidadesTables, labelsOfLocalidadesTables, unmappedRefreshStatements } from "../domain/tableRoles";
import type {
  LocalidadesMdmUnmappedParams,
  LocalidadesMdmUnmappedResult,
  LocalidadesUnmappedCounts,
  LocalidadesUnmappedLists,
} from "../types";
import { runUnmappedTransaction, type UnmappedOutcome } from "./unmappedSteps";
import { resolveUnmappedLayouts, unmappedPrivilegeIssues, type UnmappedResolved } from "./unmappedResolve";

interface UnmappedChecks {
  blockers: string[];
  privilegeInfo: string[];
}

const capped = <Item>(items: readonly Item[]): Item[] => items.slice(0, DETAIL_LIST_LIMIT);

async function checksOf(
  session: RunSession,
  params: LocalidadesMdmUnmappedParams,
  resolved: UnmappedResolved,
  timer: StepTimer
): Promise<UnmappedChecks> {
  const privilegeIssues = await timer.run(LOCALIDADES_STEP.PRIVILEGES, () => unmappedPrivilegeIssues(session, resolved));
  const blockers = [...resolved.schemaBlockers];
  if (!params.dryRun) throwIfIssues([...blockers, ...privilegeIssues]);
  return { blockers, privilegeInfo: params.dryRun ? privilegeIssues : [] };
}

/** The fills and the updates go out whole, so the picker can accept any of them; the rest are capped like the other lists. */
const isAcceptableClass = (match: ShapeMatch): boolean =>
  match.cls === SHAPE_MATCH_CLASS.FILL || match.cls === SHAPE_MATCH_CLASS.UPDATE;

const shapeMatchesOf = (matches: readonly ShapeMatch[]): ShapeMatch[] => [
  ...matches.filter(isAcceptableClass),
  ...capped(matches.filter((match) => !isAcceptableClass(match))),
];

const countOfClass = (outcome: UnmappedOutcome, cls: string): number =>
  outcome.shapes.matches.filter((match) => match.cls === cls).length;

function countsOf(outcome: UnmappedOutcome): LocalidadesUnmappedCounts {
  const { analysis, totals, writes } = outcome;
  return {
    finalRows: analysis.finalRows,
    shapeFill: countOfClass(outcome, SHAPE_MATCH_CLASS.FILL),
    shapeUpdate: countOfClass(outcome, SHAPE_MATCH_CLASS.UPDATE),
    shapeOfficial: countOfClass(outcome, SHAPE_MATCH_CLASS.OFFICIAL),
    shapeUnmatched: outcome.shapes.matches.filter((match) => match.cls === SHAPE_MATCH_CLASS.UNMATCHED || match.cls === SHAPE_MATCH_CLASS.AMBIGUOUS).length,
    shapeWritten: writes.shapeWritten,
    newOfficial: analysis.newOfficial.length,
    changedOfficial: analysis.changedOfficial.length,
    replaced: analysis.replaced.length,
    withoutShape: analysis.withoutShape.length,
    fillIne: analysis.fillIne.length,
    noSource: analysis.noSource.length,
    updated: writes.updated,
    filledIne: writes.filledIne,
    choicesApplied: writes.choicesApplied.length,
    rowsWithoutShape: totals.withoutShape,
  };
}

function listsOf(analysis: UnmappedAnalysis): LocalidadesUnmappedLists {
  return {
    [UNMAPPED_LIST_KEY.NEW_OFFICIAL]: capped(analysis.newOfficial),
    [UNMAPPED_LIST_KEY.CHANGED_OFFICIAL]: capped(analysis.changedOfficial),
    [UNMAPPED_LIST_KEY.REPLACED]: capped(analysis.replaced),
    [UNMAPPED_LIST_KEY.WITHOUT_SHAPE]: capped(analysis.withoutShape),
    [UNMAPPED_LIST_KEY.FILL_INE]: capped(analysis.fillIne),
    [UNMAPPED_LIST_KEY.NO_SOURCE]: capped(analysis.noSource),
  };
}

function buildUnmappedResult(
  params: LocalidadesMdmUnmappedParams,
  checks: UnmappedChecks,
  outcome: UnmappedOutcome,
  stepTimings: LocalidadesMdmUnmappedResult["stepTimings"]
): LocalidadesMdmUnmappedResult {
  return {
    stage: LOCALIDADES_MDM_STAGE.UNMAPPED,
    dryRun: params.dryRun,
    targetModified: outcome.targetModified,
    outcomeUnknown: outcome.outcomeUnknown,
    counts: countsOf(outcome),
    lists: listsOf(outcome.analysis),
    eligible: outcome.analysis.eligible,
    shapeMatches: shapeMatchesOf(outcome.shapes.matches),
    choicesApplied: outcome.writes.choicesApplied,
    blockers: params.dryRun ? [...checks.blockers, ...outcome.blockers] : [],
    privilegeInfo: checks.privilegeInfo,
    ...(outcome.revertBackup === undefined ? {} : { revertBackup: outcome.revertBackup }),
    refreshStatements: outcome.targetModified ? unmappedRefreshStatements(params.tables) : [],
    tables: labelsOfLocalidadesTables(params.tables, UNMAPPED_TABLE_ROLES),
    stepTimings,
  };
}

async function runOnSession(
  session: RunSession,
  params: LocalidadesMdmUnmappedParams,
  deps: RunDeps,
  onProgress?: (progress: RunProgress) => void
): Promise<LocalidadesMdmUnmappedResult> {
  const timer = createStepTimer({
    now: deps.now,
    total: plannedLocalidadesMdmStepLabels(params).length,
    onProgress,
  });
  const resolved = await timer.run(LOCALIDADES_STEP.VALIDATE, () => resolveUnmappedLayouts(session, params));
  const checks = await checksOf(session, params, resolved, timer);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const outcome = await runUnmappedTransaction(session, { params, resolved, timer });
  return buildUnmappedResult(params, checks, outcome, timer.timings);
}

export async function runUnmappedLocalidadesMdm(
  params: LocalidadesMdmUnmappedParams,
  deps: RunDeps,
  onProgress?: (progress: RunProgress) => void
): Promise<LocalidadesMdmUnmappedResult> {
  assertConfirmedOrDryRun(params, LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE);
  assertDistinctLocalidadesTables(params);
  return withRunSession(params.config, deps, (session) => runOnSession(session, params, deps, onProgress));
}
