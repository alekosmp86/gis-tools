"use client";

import React from "react";
import { Button } from "@/ui-kit/components/ui/Button";
import type { PlanFtthRunSnapshot } from "../../shared/planFtthRunStore";
import { RunPhase } from "../../shared/jobRunStore";
import { RunProgressStatus } from "../../shared/steps/RunResultParts";
import { RunStepChecklist } from "../../shared/steps/RunStepChecklist";
import styles from "../../shared/steps/WizardSteps.module.css";
import { PLAN_FTTH_IDLE_HINT, PLAN_FTTH_OPEN_REPORT_LABEL } from "../planFtthTexts";

export interface PlanFtthRunStepProps {
  snapshot: PlanFtthRunSnapshot;
  nowMs: number;
  onOpenReport: () => void;
}

const executedStepsOf = (snapshot: PlanFtthRunSnapshot): string[] | undefined => {
  if (snapshot.phase !== RunPhase.DONE || snapshot.job?.result === undefined) return undefined;
  return snapshot.job.result.stepTimings.map((timing) => timing.label);
};

export const PlanFtthRunStep: React.FC<PlanFtthRunStepProps> = ({ snapshot, nowMs, onOpenReport }) => {
  switch (snapshot.phase) {
    case RunPhase.IDLE:
      return <p className={styles.hint}>{PLAN_FTTH_IDLE_HINT}</p>;
    case RunPhase.STARTING:
    case RunPhase.RUNNING:
      return (
        <RunProgressStatus
          phase={snapshot.phase}
          startedAt={snapshot.startedAt ?? snapshot.job?.startedAt}
          nowMs={nowMs}
          plan={snapshot.plan}
          steps={snapshot.job?.steps}
          currentLabel={snapshot.job?.step || null}
        />
      );
    case RunPhase.DONE:
    case RunPhase.FAILED:
    case RunPhase.UNKNOWN:
      return (
        <div className={styles.stack}>
          <RunStepChecklist
            plan={snapshot.plan}
            steps={executedStepsOf(snapshot) ?? snapshot.job?.steps}
            currentLabel={snapshot.job?.step || null}
            phase={snapshot.phase}
          />
          <div className={styles.actions}>
            <Button onClick={onOpenReport}>
              <span>{PLAN_FTTH_OPEN_REPORT_LABEL}</span>
            </Button>
          </div>
        </div>
      );
  }
};
