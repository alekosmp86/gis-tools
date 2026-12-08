"use client";

import React from "react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { FormField } from "@/ui-kit/components/ui/FormField";
import { AlertType } from "@/ui-kit/types/ui";
import type { PlanFtthConfirmation } from "../planFtthWizardState";
import type { PlanFtthStartRequest } from "../../shared/clientTypes";
import { PASSWORD_LABEL, ReviewRunActions } from "../../shared/steps/reviewParts";
import styles from "../../shared/steps/WizardSteps.module.css";
import {
  PLAN_FTTH_ANALYSIS_HINT,
  PLAN_FTTH_BUSY_NOTE,
  PLAN_FTTH_CONFIRM_LABEL,
  PLAN_FTTH_DESTRUCTIVE_WARNING,
  PLAN_FTTH_LOAD_HINT,
} from "../planFtthTexts";
import { planFtthTableOf } from "../planFtthFile";

const SUMMARY_TABLE_LABEL = "Tabla de destino";
const SUMMARY_FILE_LABEL = "Archivo KML";
const SUMMARY_YEAR_LABEL = "Año del plan";
const LOAD_LABEL = "Cargar ahora";

const SummaryRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </>
);

export interface PlanFtthReviewStepProps {
  request: PlanFtthStartRequest;
  fileName: string;
  acknowledged: boolean;
  canAnalyze: boolean;
  canLoad: boolean;
  busy: boolean;
  runBlockedReason: string | null;
  onConfirmationChange: (patch: Partial<PlanFtthConfirmation>) => void;
  onAnalyze: () => void;
  onLoad: () => void;
}

export const PlanFtthReviewStep: React.FC<PlanFtthReviewStepProps> = ({
  request,
  fileName,
  acknowledged,
  canAnalyze,
  canLoad,
  busy,
  runBlockedReason,
  onConfirmationChange,
  onAnalyze,
  onLoad,
}) => {
  const { connection } = request;
  return (
    <div className={styles.stack}>
      <dl className={styles.summary}>
        <SummaryRow label="Servidor" value={`${connection.host}:${connection.port}`} />
        <SummaryRow label="Base de datos" value={connection.db_name} />
        <SummaryRow label="Usuario" value={connection.user} />
        <SummaryRow label={SUMMARY_FILE_LABEL} value={fileName} />
        <SummaryRow label={SUMMARY_YEAR_LABEL} value={request.year} />
        <SummaryRow label={SUMMARY_TABLE_LABEL} value={planFtthTableOf(request.schema, request.year)} />
      </dl>

      <AlertMessage type={AlertType.WARNING} text={PLAN_FTTH_DESTRUCTIVE_WARNING} />

      <div className={styles.gridAligned}>
        <FormField label={PASSWORD_LABEL} type="password" onChange={(password) => onConfirmationChange({ password })} />
      </div>
      <label className={styles.checkRow}>
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => onConfirmationChange({ acknowledged: event.target.checked })}
        />
        <span>{PLAN_FTTH_CONFIRM_LABEL}</span>
      </label>

      <ReviewRunActions
        dryRunHint={PLAN_FTTH_ANALYSIS_HINT}
        runHint={PLAN_FTTH_LOAD_HINT}
        busyNote={PLAN_FTTH_BUSY_NOTE}
        runLabel={LOAD_LABEL}
        busy={busy}
        runBlockedReason={runBlockedReason}
        canDryRun={canAnalyze}
        canRun={canLoad}
        onDryRun={onAnalyze}
        onRun={onLoad}
      />
    </div>
  );
};
