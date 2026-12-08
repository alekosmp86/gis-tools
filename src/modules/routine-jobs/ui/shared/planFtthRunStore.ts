import type { PlanFtthJobStatusView, PlanFtthStartRequest } from "./clientTypes";
import { planFtthTableOf } from "../plan-ftth/planFtthFile";
import {
  createJobRunStore,
  sharedRunStore,
  type RunMessages,
  type RunSnapshot,
  type RunStore,
  type RunStoreDeps,
} from "./jobRunStore";
import { createRoutineJobsClient } from "./routineJobsClient";

export interface PlanFtthRunPlan {
  dryRun: boolean;
  planFtthTable: string;
}

export type PlanFtthRunSnapshot = RunSnapshot<PlanFtthJobStatusView, PlanFtthRunPlan>;

export type PlanFtthRunStore = RunStore<PlanFtthStartRequest, PlanFtthJobStatusView, PlanFtthRunPlan>;

type PlanFtthRunStoreDeps = Omit<RunStoreDeps<PlanFtthStartRequest, PlanFtthJobStatusView, PlanFtthRunPlan>, "planOf" | "messages">;

const GLOBAL_KEY = "__gisToolsPlanFtthRunStore";

const MESSAGES: RunMessages = {
  startFallback: "No se pudo iniciar la carga del plan FTTH.",
  jobFailed: "La carga del plan FTTH terminó con error en el servidor.",
  unknownOutcome: (jobId) =>
    `No se pudo confirmar el resultado del trabajo ${jobId}. Revise la tabla del plan FTTH antes de volver a cargar.`,
};

const planOf = (request: PlanFtthStartRequest): PlanFtthRunPlan => ({
  dryRun: request.dryRun,
  planFtthTable: planFtthTableOf(request.schema, request.year),
});

function createPlanFtthRunStore(deps: PlanFtthRunStoreDeps): PlanFtthRunStore {
  return createJobRunStore({ ...deps, planOf, messages: MESSAGES });
}

export function getPlanFtthRunStore(): PlanFtthRunStore {
  return sharedRunStore(GLOBAL_KEY, () => {
    const client = createRoutineJobsClient();
    return createPlanFtthRunStore({
      client: {
        start: (request) => client.startPlanFtth(request),
        readStatus: (jobId) => client.readPlanFtthStatus(jobId),
      },
    });
  });
}
