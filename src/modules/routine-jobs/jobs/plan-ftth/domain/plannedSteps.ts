import { PLAN_FTTH_STEP } from "../constants";

export function plannedPlanFtthStepLabels({ dryRun }: { dryRun: boolean }): string[] {
  if (dryRun) {
    return [
      PLAN_FTTH_STEP.CHECK,
      PLAN_FTTH_STEP.VALIDATE,
      PLAN_FTTH_STEP.PREPARE_TABLE,
      PLAN_FTTH_STEP.DELETE,
      PLAN_FTTH_STEP.INSERT,
      PLAN_FTTH_STEP.ANALYZE,
      PLAN_FTTH_STEP.ROLLBACK,
    ];
  }
  return [
    PLAN_FTTH_STEP.CHECK,
    PLAN_FTTH_STEP.VALIDATE,
    PLAN_FTTH_STEP.PREPARE_TABLE,
    PLAN_FTTH_STEP.BACKUP,
    PLAN_FTTH_STEP.DELETE,
    PLAN_FTTH_STEP.INSERT,
    PLAN_FTTH_STEP.ANALYZE,
    PLAN_FTTH_STEP.COMMIT,
    PLAN_FTTH_STEP.EXPORT,
  ];
}
