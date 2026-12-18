import type { ModuleEndpointHandler } from "@/core/modules/contracts";
import { LOCALIDADES_MDM_STAGE, LOCALIDADES_UNMAPPED_LOCK_ROLES } from "../jobs/localidades-mdm/constants";
import { plannedLocalidadesMdmStepLabels } from "../jobs/localidades-mdm/domain/plannedSteps";
import { runLocalidadesMdm } from "../jobs/localidades-mdm/services/runLocalidadesMdmStage";
import type { LocalidadesMdmParams, LocalidadesMdmResult, LocalidadesMdmTableRef } from "../jobs/localidades-mdm/types";
import { failure, HTTP_STATUS, tableLockKey } from "./jobHttp";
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

/** A shapefile travels in the start request: a body over this size is refused before it is parsed. */
const MAX_START_REQUEST_BYTES = 9_000_000;
const OVERSIZED_MESSAGE = "La solicitud es demasiado grande (máximo 9 MB). Divida el archivo de forma en partes.";

const isOversized = (request: Request): boolean => Number(request.headers.get("content-length") ?? 0) > MAX_START_REQUEST_BYTES;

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
  const startLocalidadesMdm: ModuleEndpointHandler = (request) =>
    isOversized(request) ? Promise.resolve(failure(HTTP_STATUS.PAYLOAD_TOO_LARGE, OVERSIZED_MESSAGE)) : start(request);
  return { startLocalidadesMdm, readLocalidadesMdmStatus: status };
}
