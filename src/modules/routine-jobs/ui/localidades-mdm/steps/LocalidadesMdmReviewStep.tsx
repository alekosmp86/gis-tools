"use client";

import React from "react";
import { DatabaseZap, Search } from "lucide-react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { Button } from "@/ui-kit/components/ui/Button";
import { FormField } from "@/ui-kit/components/ui/FormField";
import { AlertType, ButtonVariant } from "@/ui-kit/types/ui";
import { LOCALIDADES_MDM_STAGE, TABLE_ROLES_BY_STAGE, type LocalidadesMdmTableRole } from "../../../jobs/localidades-mdm/constants";
import type { LocalidadesMdmTableRef } from "../../../jobs/localidades-mdm/types";
import type { LocalidadesMdmConfirmation } from "../localidadesMdmWizardState";
import type { LocalidadesMdmStartRequest } from "../../shared/clientTypes";
import { PASSWORD_LABEL } from "../../shared/steps/reviewParts";
import styles from "../../shared/steps/WizardSteps.module.css";
import {
  LOCALIDADES_ANALYSIS_HINT,
  LOCALIDADES_BUSY_NOTE,
  LOCALIDADES_CONFIRM_LABEL,
  LOCALIDADES_DESTRUCTIVE_WARNING,
  LOCALIDADES_LOAD_HINT,
  LOCALIDADES_ROLE_TITLES,
  LOCALIDADES_UNMAPPED_CONFIRM_LABEL,
  LOCALIDADES_UNMAPPED_DESTRUCTIVE_WARNING,
  LOCALIDADES_UNMAPPED_LOAD_HINT,
} from "../localidadesMdmTexts";

const ICON_SIZE = 15;

const ActionLabel: React.FC<{ icon: React.ReactNode; label: string }> = ({ icon, label }) => (
  <>
    {icon}
    <span>{label}</span>
  </>
);

const SummaryRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </>
);

const refLabelOf = (ref: LocalidadesMdmTableRef): string => `${ref.schema}.${ref.table}`;

function sourceRowsOf(request: LocalidadesMdmStartRequest): React.ReactNode {
  if (request.stage !== LOCALIDADES_MDM_STAGE.CATALOG) return null;
  return (
    <>
      <SummaryRow label="Catálogo" value={`${request.catalog.fileName} (${request.catalog.rows.length} filas)`} />
      <SummaryRow label="Asignación" value={`${request.mapping.fileName} (${request.mapping.rows.length} filas)`} />
    </>
  );
}

function tableRowsOf(request: LocalidadesMdmStartRequest): React.ReactNode {
  const tables: Partial<Record<LocalidadesMdmTableRole, LocalidadesMdmTableRef>> = request.tables;
  return TABLE_ROLES_BY_STAGE[request.stage].map((role) => {
    const ref = tables[role];
    return ref === undefined ? null : <SummaryRow key={role} label={LOCALIDADES_ROLE_TITLES[role]} value={refLabelOf(ref)} />;
  });
}

const TEXT_BY_STAGE = {
  [LOCALIDADES_MDM_STAGE.CATALOG]: {
    warning: LOCALIDADES_DESTRUCTIVE_WARNING,
    confirm: LOCALIDADES_CONFIRM_LABEL,
    loadHint: LOCALIDADES_LOAD_HINT,
  },
  [LOCALIDADES_MDM_STAGE.UNMAPPED]: {
    warning: LOCALIDADES_UNMAPPED_DESTRUCTIVE_WARNING,
    confirm: LOCALIDADES_UNMAPPED_CONFIRM_LABEL,
    loadHint: LOCALIDADES_UNMAPPED_LOAD_HINT,
  },
};

export interface LocalidadesMdmReviewStepProps {
  request: LocalidadesMdmStartRequest;
  acknowledged: boolean;
  canAnalyze: boolean;
  canLoad: boolean;
  busy: boolean;
  runBlockedReason: string | null;
  onConfirmationChange: (patch: Partial<LocalidadesMdmConfirmation>) => void;
  onAnalyze: () => void;
  onLoad: () => void;
  /** The code picker of the unmapped stage, shown above the confirmation. */
  choicesSection?: React.ReactNode;
  /** The optional shapefile of the unmapped stage (LG-19). */
  shapesSection?: React.ReactNode;
}

export const LocalidadesMdmReviewStep: React.FC<LocalidadesMdmReviewStepProps> = ({
  request,
  acknowledged,
  canAnalyze,
  canLoad,
  busy,
  runBlockedReason,
  onConfirmationChange,
  onAnalyze,
  onLoad,
  choicesSection,
  shapesSection,
}) => {
  const { connection } = request;
  const blocked = busy || runBlockedReason !== null;
  const text = TEXT_BY_STAGE[request.stage];

  return (
    <div className={styles.stack}>
      <dl className={styles.summary}>
        <SummaryRow label="Servidor" value={`${connection.host}:${connection.port}`} />
        <SummaryRow label="Base de datos" value={connection.db_name} />
        <SummaryRow label="Usuario" value={connection.user} />
        {sourceRowsOf(request)}
        {tableRowsOf(request)}
      </dl>

      {choicesSection}
      {shapesSection}
      <AlertMessage type={AlertType.WARNING} text={text.warning} />

      <div className={styles.gridAligned}>
        <FormField label={PASSWORD_LABEL} type="password" onChange={(password) => onConfirmationChange({ password })} />
      </div>
      <label className={styles.checkRow}>
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => onConfirmationChange({ acknowledged: event.target.checked })}
        />
        <span>{text.confirm}</span>
      </label>

      <p className={styles.hint}>{LOCALIDADES_ANALYSIS_HINT}</p>
      <p className={styles.hint}>{text.loadHint}</p>
      {busy && <AlertMessage type={AlertType.WARNING} text={LOCALIDADES_BUSY_NOTE} />}
      {runBlockedReason !== null && <AlertMessage type={AlertType.WARNING} text={runBlockedReason} />}
      <div className={styles.actions}>
        <Button variant={ButtonVariant.SECONDARY} isDisabled={blocked || !canAnalyze} onClick={onAnalyze}>
          <ActionLabel icon={<Search size={ICON_SIZE} />} label="Analizar" />
        </Button>
        <Button isDisabled={blocked || !canLoad} onClick={onLoad}>
          <ActionLabel icon={<DatabaseZap size={ICON_SIZE} />} label="Cargar ahora" />
        </Button>
      </div>
    </div>
  );
};
