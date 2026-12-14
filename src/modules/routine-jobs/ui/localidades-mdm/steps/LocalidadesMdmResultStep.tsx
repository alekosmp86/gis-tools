"use client";

import React from "react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { AlertType } from "@/ui-kit/types/ui";
import type { LocalidadesMdmRunSnapshot } from "../../shared/localidadesMdmRunStore";
import { RunPhase } from "../../shared/jobRunStore";
import { RunProgressStatus, RunResultActions } from "../../shared/steps/RunResultParts";
import { RunStepChecklist } from "../../shared/steps/RunStepChecklist";
import styles from "../../shared/steps/WizardSteps.module.css";
import { textOr } from "../../shared/reportFormat";
import { LocalidadesMdmReport } from "../LocalidadesMdmReport";
import {
  LOCALIDADES_FAILED_FALLBACK,
  LOCALIDADES_IDLE_HINT,
  LOCALIDADES_NO_REPORT_MESSAGE,
  LOCALIDADES_UNKNOWN_ADVICE,
  LOCALIDADES_UNKNOWN_TITLE,
} from "../localidadesMdmTexts";

export interface LocalidadesMdmResultStepProps {
  snapshot: LocalidadesMdmRunSnapshot;
  nowMs: number;
  onNewRun: () => void;
  onBackToReview: () => void;
}

function Checklist({ snapshot }: { snapshot: LocalidadesMdmRunSnapshot }) {
  return (
    <RunStepChecklist
      plan={snapshot.plan}
      steps={snapshot.job?.steps}
      currentLabel={snapshot.job?.step || null}
      phase={snapshot.phase}
    />
  );
}

export const LocalidadesMdmResultStep: React.FC<LocalidadesMdmResultStepProps> = ({
  snapshot,
  nowMs,
  onNewRun,
  onBackToReview,
}) => {
  const actions = <RunResultActions onNewRun={onNewRun} onBackToReview={onBackToReview} />;
  switch (snapshot.phase) {
    case RunPhase.IDLE:
      return <p className={styles.hint}>{LOCALIDADES_IDLE_HINT}</p>;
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
    case RunPhase.DONE: {
      const result = snapshot.job?.result;
      return (
        <div className={styles.stack}>
          {result ? (
            <LocalidadesMdmReport result={result} />
          ) : (
            <AlertMessage type={AlertType.WARNING} text={LOCALIDADES_NO_REPORT_MESSAGE} />
          )}
          {actions}
        </div>
      );
    }
    case RunPhase.FAILED:
      return (
        <div className={styles.stack}>
          <AlertMessage type={AlertType.ERROR} text={textOr(snapshot.error, LOCALIDADES_FAILED_FALLBACK)} />
          <Checklist snapshot={snapshot} />
          {actions}
        </div>
      );
    case RunPhase.UNKNOWN:
      return (
        <div className={styles.stack}>
          <AlertMessage type={AlertType.ERROR} text={LOCALIDADES_UNKNOWN_TITLE} />
          <p className={styles.hint}>{`Identificador del trabajo: ${snapshot.jobId ?? "no disponible"}. ${LOCALIDADES_UNKNOWN_ADVICE}`}</p>
          <Checklist snapshot={snapshot} />
          {actions}
        </div>
      );
  }
};
