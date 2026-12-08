"use client";

import React from "react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { AlertType } from "@/ui-kit/types/ui";
import type { PlanFtthRunSnapshot } from "../../shared/planFtthRunStore";
import { RunPhase } from "../../shared/jobRunStore";
import { RunResultActions } from "../../shared/steps/RunResultParts";
import styles from "../../shared/steps/WizardSteps.module.css";
import { PlanFtthReport } from "../PlanFtthReport";
import {
  PLAN_FTTH_FAILED_FALLBACK,
  PLAN_FTTH_IDLE_HINT,
  PLAN_FTTH_NO_REPORT_MESSAGE,
  PLAN_FTTH_RUN_ACTIVE_HINT,
  PLAN_FTTH_UNKNOWN_ADVICE,
  PLAN_FTTH_UNKNOWN_TITLE,
} from "../planFtthTexts";
import { textOr } from "../../shared/reportFormat";

export interface PlanFtthResultStepProps {
  snapshot: PlanFtthRunSnapshot;
  onNewRun: () => void;
  onBackToReview: () => void;
}

export const PlanFtthResultStep: React.FC<PlanFtthResultStepProps> = ({ snapshot, onNewRun, onBackToReview }) => {
  const actions = <RunResultActions onNewRun={onNewRun} onBackToReview={onBackToReview} />;
  switch (snapshot.phase) {
    case RunPhase.IDLE:
      return <p className={styles.hint}>{PLAN_FTTH_IDLE_HINT}</p>;
    case RunPhase.STARTING:
    case RunPhase.RUNNING:
      return <p className={styles.hint}>{PLAN_FTTH_RUN_ACTIVE_HINT}</p>;
    case RunPhase.DONE: {
      const result = snapshot.job?.result;
      return (
        <div className={styles.stack}>
          {result ? <PlanFtthReport result={result} /> : <AlertMessage type={AlertType.WARNING} text={PLAN_FTTH_NO_REPORT_MESSAGE} />}
          {actions}
        </div>
      );
    }
    case RunPhase.FAILED:
      return (
        <div className={styles.stack}>
          <AlertMessage type={AlertType.ERROR} text={textOr(snapshot.error, PLAN_FTTH_FAILED_FALLBACK)} />
          {actions}
        </div>
      );
    case RunPhase.UNKNOWN:
      return (
        <div className={styles.stack}>
          <AlertMessage type={AlertType.ERROR} text={PLAN_FTTH_UNKNOWN_TITLE} />
          <p className={styles.hint}>{`Identificador del trabajo: ${snapshot.jobId ?? "no disponible"}. ${PLAN_FTTH_UNKNOWN_ADVICE}`}</p>
          {actions}
        </div>
      );
  }
};
