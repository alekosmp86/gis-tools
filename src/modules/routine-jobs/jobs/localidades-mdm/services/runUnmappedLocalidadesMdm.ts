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
import { plannedLocalidadesMdmStepLabels } from "../domain/plannedSteps";
import { assertDistinctLocalidadesTables, labelsOfLocalidadesTables, unmappedRefreshStatements } from "../domain/tableRoles";
import type { LocalidadesMdmUnmappedParams, LocalidadesUnmappedCounts, LocalidadesUnmappedLists, LocalidadesMdmUnmappedResult } from "../types";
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

function countsOf(outcome: UnmappedOutcome): LocalidadesUnmappedCounts {
  const { analysis } = outcome;
  return {
    sinMapeoRows: outcome.sinMapeoRows,
    newUnmapped: analysis.newUnmapped.length,
    inViews: analysis.inViews.length,
    notInFinal: analysis.notInFinal.length,
    geometryIne: analysis.geometryIne.length,
    geometryCorreo: analysis.geometryCorreo.length,
    geometryNone: analysis.geometryNone.length,
    withoutCode: outcome.withoutCode.length,
    inserted: outcome.inserted,
    filledIne: outcome.filledIne,
    filledCorreo: outcome.filledCorreo,
  };
}

function listsOf(outcome: UnmappedOutcome): LocalidadesUnmappedLists {
  const { analysis } = outcome;
  return {
    [UNMAPPED_LIST_KEY.NEW]: capped(analysis.newUnmapped),
    [UNMAPPED_LIST_KEY.IN_VIEWS]: capped(analysis.inViews),
    [UNMAPPED_LIST_KEY.NOT_IN_FINAL]: capped(analysis.notInFinal),
    [UNMAPPED_LIST_KEY.GEOMETRY_INE]: capped(analysis.geometryIne),
    [UNMAPPED_LIST_KEY.GEOMETRY_CORREO]: capped(analysis.geometryCorreo),
    [UNMAPPED_LIST_KEY.GEOMETRY_NONE]: capped(analysis.geometryNone),
    [UNMAPPED_LIST_KEY.WITHOUT_CODE]: capped(outcome.withoutCode),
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
    lists: listsOf(outcome),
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
