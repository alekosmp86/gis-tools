import type { LocalidadesMdmStage } from "../../jobs/localidades-mdm/constants";
import type { LocalidadesMdmJobStatusView, LocalidadesMdmStartRequest } from "./clientTypes";
import {
  createJobRunStore,
  sharedRunStore,
  type RunMessages,
  type RunSnapshot,
  type RunStore,
  type RunStoreDeps,
} from "./jobRunStore";
import { createRoutineJobsClient } from "./routineJobsClient";

export interface LocalidadesMdmRunPlan {
  dryRun: boolean;
  localidadesMdmStage: LocalidadesMdmStage;
  choices?: readonly unknown[];
}

export type LocalidadesMdmRunSnapshot = RunSnapshot<LocalidadesMdmJobStatusView, LocalidadesMdmRunPlan>;

export type LocalidadesMdmRunStore = RunStore<LocalidadesMdmStartRequest, LocalidadesMdmJobStatusView, LocalidadesMdmRunPlan>;

type LocalidadesMdmRunStoreDeps = Omit<
  RunStoreDeps<LocalidadesMdmStartRequest, LocalidadesMdmJobStatusView, LocalidadesMdmRunPlan>,
  "planOf" | "messages"
>;

const GLOBAL_KEY = "__gisToolsLocalidadesMdmRunStore";

const MESSAGES: RunMessages = {
  startFallback: "No se pudo iniciar la carga de localidades MDM.",
  jobFailed: "La carga de localidades MDM terminó con error en el servidor.",
  unknownOutcome: (jobId) =>
    `No se pudo confirmar el resultado del trabajo ${jobId}. Revise la tabla final de localidades MDM antes de volver a cargar.`,
};

const planOf = (request: LocalidadesMdmStartRequest): LocalidadesMdmRunPlan => ({
  dryRun: request.dryRun,
  localidadesMdmStage: request.stage,
  choices: "choices" in request ? request.choices : undefined,
});

function createLocalidadesMdmRunStore(deps: LocalidadesMdmRunStoreDeps): LocalidadesMdmRunStore {
  return createJobRunStore({ ...deps, planOf, messages: MESSAGES });
}

export function getLocalidadesMdmRunStore(): LocalidadesMdmRunStore {
  return sharedRunStore(GLOBAL_KEY, () => {
    const client = createRoutineJobsClient();
    return createLocalidadesMdmRunStore({
      client: {
        start: (request) => client.startLocalidadesMdm(request),
        readStatus: (jobId) => client.readLocalidadesMdmStatus(jobId),
      },
    });
  });
}
