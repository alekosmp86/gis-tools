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
    locked: [LOCALIDADES_STEP.LOCK_GEOMETRIA],
    compare: LOCALIDADES_STEP.CLASSIFY,
    writes: [
      LOCALIDADES_STEP.UPDATE_GEOMETRIA,
      LOCALIDADES_STEP.FILL_INE,
      LOCALIDADES_STEP.BACKUP,
    ],
  },
};

interface PlannedRun {
  dryRun: boolean;
  stage: LocalidadesMdmStage;
  choices?: readonly unknown[];
}

const writesOf = (run: PlannedRun, steps: StageSteps): string[] => {
  if (run.stage !== LOCALIDADES_MDM_STAGE.UNMAPPED || run.choices === undefined || run.choices.length === 0) return steps.writes;
  return [
    LOCALIDADES_STEP.UPDATE_GEOMETRIA,
    LOCALIDADES_STEP.APPLY_CHOICES,
    LOCALIDADES_STEP.FILL_INE,
    LOCALIDADES_STEP.BACKUP,
  ];
};

export function plannedLocalidadesMdmStepLabels(run: PlannedRun): string[] {
  const steps = STEPS_BY_STAGE[run.stage];
  const head = [LOCALIDADES_STEP.VALIDATE, LOCALIDADES_STEP.PRIVILEGES];
  if (run.dryRun) return [...head, steps.compare];
  return [
    ...head,
    ...steps.locked,
    steps.compare,
    ...writesOf(run, steps),
    LOCALIDADES_STEP.ANALYZE,
    LOCALIDADES_STEP.COMMIT,
  ];
}
