import { createStepTimer, type StepTimer } from "../../cargar-padrones/services/runSteps";
import type { RunDeps, RunProgress, RunSession } from "../../cargar-padrones/types";
import { assertConfirmedOrDryRun, throwIfIssues } from "../../shared/preflightAsserts";
import { runTransaction, withRunSession, type TransactionMessages } from "../../shared/transaction";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { PLAN_FTTH_CONFIRM_REQUIRED_MESSAGE, PLAN_FTTH_STEP } from "../constants";
import { readKmlPlacemarks } from "../domain/kmlReader";
import { buildPlanFtthLoad, type PlanFtthLoad } from "../domain/placemarkRows";
import { plannedPlanFtthStepLabels } from "../domain/plannedSteps";
import { planFtthLabelOf, planFtthTableLayout } from "../domain/tableSql";
import type { PlanFtthParams, PlanFtthResult } from "../types";
import { invalidGeometryIssuesOf, writePlanFtth, type PlanFtthWriteOutcome } from "./planFtthSteps";
import { planFtthPreflightIssues, readTableState, type PlanFtthTableState } from "./preflight";

const COMMIT_UNKNOWN_WARNING =
  "No se pudo confirmar el COMMIT: verifique la tabla del plan FTTH antes de reintentar.";

const PLAN_FTTH_TRANSACTION: TransactionMessages = {
  jobLabel: "carga del plan FTTH",
  untouched: "La tabla del plan FTTH no fue modificada.",
  unverified: "No se pudo revertir la transacción: verifique la tabla del plan FTTH.",
};

interface Prepared {
  state: PlanFtthTableState;
  blockers: string[];
}

interface WriteRun extends PlanFtthWriteOutcome {
  targetModified: boolean;
  outcomeUnknown: boolean;
  commitError?: string;
}

async function prepare(
  session: RunSession,
  target: TableLayout,
  year: string,
  load: PlanFtthLoad,
  timer: StepTimer
): Promise<Prepared> {
  const checked = await timer.run(PLAN_FTTH_STEP.CHECK, async () => {
    const state = await readTableState(session, target, year);
    return { state, issues: await planFtthPreflightIssues(session, target, year, state) };
  });
  const geometry =
    load.blockers.length === 0
      ? await timer.run(PLAN_FTTH_STEP.VALIDATE, () => invalidGeometryIssuesOf(session, load.rows))
      : [];
  return { state: checked.state, blockers: [...load.blockers, ...checked.issues, ...geometry] };
}

async function writeRun(
  session: RunSession,
  params: PlanFtthParams,
  target: TableLayout,
  load: PlanFtthLoad,
  state: PlanFtthTableState,
  timer: StepTimer
): Promise<WriteRun> {
  const outcome = await runTransaction(
    session,
    {
      dryRun: params.dryRun,
      secret: params.config.password,
      timer,
      steps: { commit: PLAN_FTTH_STEP.COMMIT, rollback: PLAN_FTTH_STEP.ROLLBACK },
      messages: PLAN_FTTH_TRANSACTION,
    },
    () =>
      writePlanFtth(
        session,
        {
          target,
          year: params.year,
          dryRun: params.dryRun,
          rows: load.rows,
          rowsBefore: state.rows,
          tableExists: state.tableExists,
        },
        timer
      )
  );
  return {
    ...outcome.body,
    targetModified: outcome.targetsModified,
    outcomeUnknown: outcome.outcomeUnknown,
    commitError: outcome.commitError,
  };
}

function buildResult(
  params: PlanFtthParams,
  load: PlanFtthLoad,
  prepared: Prepared,
  write: WriteRun | undefined,
  stepTimings: PlanFtthResult["stepTimings"]
): PlanFtthResult {
  return {
    dryRun: params.dryRun,
    targetModified: write?.targetModified ?? false,
    outcomeUnknown: write?.outcomeUnknown ?? false,
    table: planFtthLabelOf(params.schema, params.year),
    tableExisted: prepared.state.tableExists,
    tableCreated: !params.dryRun && !prepared.state.tableExists && write !== undefined,
    tableWouldBeCreated: params.dryRun && !prepared.state.tableExists && write !== undefined,
    rowsBefore: prepared.state.rows,
    inserted: write?.inserted ?? 0,
    placemarks: load.rows.map((row) => ({ conca: row.conca, description: row.fuente_geom })),
    warnings: [...load.warnings, ...(write?.commitError === undefined ? [] : [COMMIT_UNKNOWN_WARNING])],
    blockers: prepared.blockers,
    ...(write?.backup === undefined ? {} : { backup: write.backup }),
    stepTimings,
  };
}

async function runOnSession(
  session: RunSession,
  params: PlanFtthParams,
  load: PlanFtthLoad,
  deps: RunDeps,
  onProgress?: (progress: RunProgress) => void
): Promise<PlanFtthResult> {
  const timer = createStepTimer({ now: deps.now, total: plannedPlanFtthStepLabels(params).length, onProgress });
  const target = planFtthTableLayout(params.schema, params.year);
  const prepared = await prepare(session, target, params.year, load, timer);
  if (!params.dryRun) throwIfIssues(prepared.blockers);
  const write =
    prepared.blockers.length === 0 ? await writeRun(session, params, target, load, prepared.state, timer) : undefined;
  return buildResult(params, load, prepared, write, timer.timings);
}

export async function runPlanFtth(
  params: PlanFtthParams,
  deps: RunDeps,
  onProgress?: (progress: RunProgress) => void
): Promise<PlanFtthResult> {
  assertConfirmedOrDryRun(params, PLAN_FTTH_CONFIRM_REQUIRED_MESSAGE);
  const load = buildPlanFtthLoad(readKmlPlacemarks(params.kml), params.year);
  return withRunSession(params.config, deps, (session) => runOnSession(session, params, load, deps, onProgress));
}
