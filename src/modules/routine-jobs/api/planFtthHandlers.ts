import type { ModuleEndpointHandler } from "@/core/modules/contracts";
import { planFtthTableName } from "../jobs/plan-ftth/domain/tableSql";
import { plannedPlanFtthStepLabels } from "../jobs/plan-ftth/domain/plannedSteps";
import { runPlanFtth } from "../jobs/plan-ftth/services/runPlanFtth";
import type { PlanFtthParams, PlanFtthResult } from "../jobs/plan-ftth/types";
import { tableLockKey } from "./jobHttp";
import { parsePlanFtthStartRequest } from "./planFtthRequestParsing";
import { createStageJobHandlers, type StageJobDeps } from "./stageJobHandlers";

export type PlanFtthHandlerDeps = StageJobDeps<PlanFtthParams, PlanFtthResult>;

export interface PlanFtthHandlers {
  readonly startPlanFtth: ModuleEndpointHandler;
  readonly readPlanFtthStatus: ModuleEndpointHandler;
}

export function createPlanFtthHandlers(overrides: Partial<PlanFtthHandlerDeps> = {}): PlanFtthHandlers {
  const { start, status } = createStageJobHandlers<PlanFtthParams, PlanFtthResult>(
    {
      namespace: "plan-ftth",
      conflictMessage: "Ya hay una carga del plan FTTH en curso para esta tabla.",
      parse: parsePlanFtthStartRequest,
      lockKeysOf: (params) => [tableLockKey(params.config, params.schema, planFtthTableName(params.year))],
      plannedSteps: plannedPlanFtthStepLabels,
      run: runPlanFtth,
    },
    overrides
  );
  return { startPlanFtth: start, readPlanFtthStatus: status };
}
