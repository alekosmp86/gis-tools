"use client";

import React from "react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { SelectField } from "@/ui-kit/components/ui/SelectField";
import { AlertType } from "@/ui-kit/types/ui";
import styles from "../../shared/steps/WizardSteps.module.css";
import { yearFromFileName } from "../planFtthFile";
import {
  PLAN_FTTH_FILE_HINT,
  PLAN_FTTH_TABLE_HINT,
  PLAN_FTTH_YEAR_FROM_NAME_HINT,
  PLAN_FTTH_YEAR_LABEL,
} from "../planFtthTexts";
import { planFtthYearOptionsOf } from "../planFtthYearOptions";
import { PlanFtthFileDropzone } from "./PlanFtthFileDropzone";

export interface PlanFtthFileStepProps {
  fileName: string | null;
  fileError: string | null;
  year: string;
  tableName: string | null;
  blockingReason: string | null;
  onFileChosen: (file: File) => void;
  onYearChange: (year: string) => void;
}

export const PlanFtthFileStep: React.FC<PlanFtthFileStepProps> = ({
  fileName,
  fileError,
  year,
  tableName,
  blockingReason,
  onFileChosen,
  onYearChange,
}) => {
  const yearOptions = planFtthYearOptionsOf(
    new Date().getFullYear(),
    year,
    fileName === null ? null : yearFromFileName(fileName)
  );
  return (
    <div className={styles.stack}>
      <PlanFtthFileDropzone onFileChosen={onFileChosen} />
      {fileName !== null && <p className={styles.hint}>{`Archivo elegido: ${fileName}`}</p>}
      {fileError !== null && <AlertMessage type={AlertType.ERROR} text={fileError} />}
      <p className={styles.hint}>{PLAN_FTTH_FILE_HINT}</p>

      <SelectField label={PLAN_FTTH_YEAR_LABEL} value={year} options={yearOptions} onChange={onYearChange} />
      <p className={styles.hint}>{PLAN_FTTH_YEAR_FROM_NAME_HINT}</p>
      {tableName !== null && <p className={styles.hint}>{`${PLAN_FTTH_TABLE_HINT}: ${tableName}`}</p>}

      {blockingReason !== null && <AlertMessage type={AlertType.WARNING} text={blockingReason} />}
    </div>
  );
};
