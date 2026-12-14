"use client";

import React from "react";
import { LOCALIDADES_MDM_STAGE, type LocalidadesMdmStage } from "../../../jobs/localidades-mdm/constants";
import styles from "../LocalidadesMdm.module.css";
import {
  LOCALIDADES_STAGE_CATALOG_LABEL,
  LOCALIDADES_STAGE_EXPLANATION,
  LOCALIDADES_STAGE_LABEL,
  LOCALIDADES_STAGE_UNMAPPED_LABEL,
} from "../localidadesMdmTexts";

const STAGE_OPTIONS: ReadonlyArray<{ stage: LocalidadesMdmStage; label: string }> = [
  { stage: LOCALIDADES_MDM_STAGE.CATALOG, label: LOCALIDADES_STAGE_CATALOG_LABEL },
  { stage: LOCALIDADES_MDM_STAGE.UNMAPPED, label: LOCALIDADES_STAGE_UNMAPPED_LABEL },
];

export interface LocalidadesMdmStageFieldProps {
  stage: LocalidadesMdmStage;
  onStageChange: (stage: LocalidadesMdmStage) => void;
}

export const LocalidadesMdmStageField: React.FC<LocalidadesMdmStageFieldProps> = ({ stage, onStageChange }) => (
  <fieldset className={styles.stageGroup}>
    <legend>{LOCALIDADES_STAGE_LABEL}</legend>
    {STAGE_OPTIONS.map((option) => (
      <label key={option.stage} className={styles.stageOption}>
        <input
          type="radio"
          name="localidades-mdm-stage"
          value={option.stage}
          checked={stage === option.stage}
          onChange={() => onStageChange(option.stage)}
        />
        <span>{option.label}</span>
      </label>
    ))}
    <p className={styles.explanation}>{LOCALIDADES_STAGE_EXPLANATION}</p>
  </fieldset>
);
