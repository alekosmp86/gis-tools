"use client";

import React from "react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { FileChooserDropzone } from "@/ui-kit/components/FileChooserDropzone";
import { AlertType } from "@/ui-kit/types/ui";
import styles from "../../shared/steps/WizardSteps.module.css";
import { SOURCE_KEY, type SourceKey, type SourceState } from "../localidadesMdmWizardState";
import {
  LOCALIDADES_CATALOG_DROPZONE_TITLE,
  LOCALIDADES_CATALOG_HEADERS_HINT,
  LOCALIDADES_DROPZONE_SUBTITLE,
  LOCALIDADES_FILES_ORIGIN,
  LOCALIDADES_FORMAT_BADGES,
  LOCALIDADES_MAPPING_DROPZONE_TITLE,
  LOCALIDADES_MAPPING_HEADERS_HINT,
} from "../localidadesMdmTexts";

const SPREADSHEET_ACCEPT = ".xls,.xlsx";

interface SourcePanelCopy {
  title: string;
  headersHint: string;
}

const COPY_BY_SOURCE: Record<SourceKey, SourcePanelCopy> = {
  [SOURCE_KEY.CATALOG]: { title: LOCALIDADES_CATALOG_DROPZONE_TITLE, headersHint: LOCALIDADES_CATALOG_HEADERS_HINT },
  [SOURCE_KEY.MAPPING]: { title: LOCALIDADES_MAPPING_DROPZONE_TITLE, headersHint: LOCALIDADES_MAPPING_HEADERS_HINT },
};

const rowsText = (count: number): string => `${count} ${count === 1 ? "fila" : "filas"}`;

const SourcePanel: React.FC<{
  copy: SourcePanelCopy;
  state: SourceState;
  onFileChosen: (file: File) => void;
}> = ({ copy, state, onFileChosen }) => (
  <div className={styles.stack}>
    <FileChooserDropzone
      accept={SPREADSHEET_ACCEPT}
      title={copy.title}
      subtitle={LOCALIDADES_DROPZONE_SUBTITLE}
      formatBadges={LOCALIDADES_FORMAT_BADGES}
      onFilesChosen={([file]) => {
        if (file) onFileChosen(file);
      }}
    />
    {state.draft !== null && (
      <p className={styles.hint}>{`Archivo elegido: ${state.draft.fileName} (${rowsText(state.draft.rows.length)})`}</p>
    )}
    {state.error !== null && <AlertMessage type={AlertType.ERROR} text={state.error} />}
    <p className={styles.hint}>{copy.headersHint}</p>
  </div>
);

export interface LocalidadesMdmFilesStepProps {
  sources: Record<SourceKey, SourceState>;
  blockingReason: string | null;
  onFileChosen: (key: SourceKey, file: File) => void;
}

export const LocalidadesMdmFilesStep: React.FC<LocalidadesMdmFilesStepProps> = ({ sources, blockingReason, onFileChosen }) => (
  <div className={styles.stack}>
    <p className={styles.hint}>{LOCALIDADES_FILES_ORIGIN}</p>
    <SourcePanel
      copy={COPY_BY_SOURCE[SOURCE_KEY.CATALOG]}
      state={sources[SOURCE_KEY.CATALOG]}
      onFileChosen={(file) => onFileChosen(SOURCE_KEY.CATALOG, file)}
    />
    <SourcePanel
      copy={COPY_BY_SOURCE[SOURCE_KEY.MAPPING]}
      state={sources[SOURCE_KEY.MAPPING]}
      onFileChosen={(file) => onFileChosen(SOURCE_KEY.MAPPING, file)}
    />
    {blockingReason !== null && <AlertMessage type={AlertType.WARNING} text={blockingReason} />}
  </div>
);
