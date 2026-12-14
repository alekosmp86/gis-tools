import { LOCALIDADES_MDM_STAGE, LOCALIDADES_STEP, type LocalidadesMdmStage } from "../constants";

interface StageSteps {
  locked: string[];
  compare: string;
  writes: string[];
}

const STEPS_BY_STAGE: Record<LocalidadesMdmStage, StageSteps> = {
  [LOCALIDADES_MDM_STAGE.CATALOG]: {
    locked: [LOCALIDADES_STEP.LOCK],
    compare: LOCALIDADES_STEP.COMPARE,
    writes: [LOCALIDADES_STEP.BACKUP, LOCALIDADES_STEP.STAGING, LOCALIDADES_STEP.INSERT, LOCALIDADES_STEP.UPDATE],
  },
  [LOCALIDADES_MDM_STAGE.UNMAPPED]: {
    locked: [LOCALIDADES_STEP.LOCK_SIN_MAPEO],
    compare: LOCALIDADES_STEP.CLASSIFY,
    writes: [
      LOCALIDADES_STEP.BACKUP,
      LOCALIDADES_STEP.INSERT_SIN_MAPEO,
      LOCALIDADES_STEP.FILL_INE,
      LOCALIDADES_STEP.FILL_CORREO,
    ],
  },
};

export function plannedLocalidadesMdmStepLabels({ dryRun, stage }: { dryRun: boolean; stage: LocalidadesMdmStage }): string[] {
  const steps = STEPS_BY_STAGE[stage];
  const head = [LOCALIDADES_STEP.VALIDATE, LOCALIDADES_STEP.PRIVILEGES];
  if (dryRun) return [...head, steps.compare];
  return [
    ...head,
    ...steps.locked,
    steps.compare,
    ...steps.writes,
    LOCALIDADES_STEP.ANALYZE,
    LOCALIDADES_STEP.COMMIT,
  ];
}
