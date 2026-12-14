import type { ModuleEndpointHandler } from "@/core/modules/contracts";
import { LOCALIDADES_MDM_STAGE, LOCALIDADES_UNMAPPED_LOCK_ROLES } from "../jobs/localidades-mdm/constants";
import { plannedLocalidadesMdmStepLabels } from "../jobs/localidades-mdm/domain/plannedSteps";
import { runLocalidadesMdm } from "../jobs/localidades-mdm/services/runLocalidadesMdmStage";
import type { LocalidadesMdmParams, LocalidadesMdmResult, LocalidadesMdmTableRef } from "../jobs/localidades-mdm/types";
import { tableLockKey } from "./jobHttp";
import { parseLocalidadesMdmStartRequest } from "./localidadesMdmRequestParsing";
import { createStageJobHandlers, type StageJobDeps } from "./stageJobHandlers";

export type LocalidadesMdmHandlerDeps = StageJobDeps<LocalidadesMdmParams, LocalidadesMdmResult>;

export interface LocalidadesMdmHandlers {
  readonly startLocalidadesMdm: ModuleEndpointHandler;
  readonly readLocalidadesMdmStatus: ModuleEndpointHandler;
}

const lockedTablesOf = (params: LocalidadesMdmParams): LocalidadesMdmTableRef[] =>
  params.stage === LOCALIDADES_MDM_STAGE.CATALOG
    ? Object.values(params.tables)
    : LOCALIDADES_UNMAPPED_LOCK_ROLES.map((role) => params.tables[role]);

const lockKeysOfLocalidades = (params: LocalidadesMdmParams): string[] =>
  lockedTablesOf(params).map((target) => tableLockKey(params.config, target.schema, target.table));

export function createLocalidadesMdmHandlers(overrides: Partial<LocalidadesMdmHandlerDeps> = {}): LocalidadesMdmHandlers {
  const { start, status } = createStageJobHandlers<LocalidadesMdmParams, LocalidadesMdmResult>(
    {
      namespace: "localidades-mdm",
      conflictMessage: "Ya hay una carga de localidades MDM en curso para estas tablas.",
      parse: parseLocalidadesMdmStartRequest,
      lockKeysOf: lockKeysOfLocalidades,
      plannedSteps: plannedLocalidadesMdmStepLabels,
      run: runLocalidadesMdm,
    },
    overrides
  );
  return { startLocalidadesMdm: start, readLocalidadesMdmStatus: status };
}
