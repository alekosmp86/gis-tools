"use client";

import React from "react";
import { Download } from "lucide-react";
import { Button } from "@/ui-kit/components/ui/Button";
import { ButtonVariant } from "@/ui-kit/types/ui";
import { UNMAPPED_LIST_KEY } from "../../jobs/localidades-mdm/constants";
import type { AppliedLocalidadChoice, GeometriaListRef, LocalidadesMdmUnmappedResult } from "../../jobs/localidades-mdm/types";
import { CollapsibleSection } from "../shared/CollapsibleSection";
import { downloadBlob } from "../shared/downloadBlob";
import {
  KpiCards,
  ListSection,
  OutcomeBanners,
  RowsTable,
  SectionTitle,
  TimingsSection,
  type TableColumn,
} from "../shared/ReportParts";
import { RefreshSuggestion } from "../shared/RefreshSuggestion";
import { RevertBackupSection } from "../shared/RevertBackupSection";
import sharedStyles from "../shared/ReportShared.module.css";
import styles from "./LocalidadesMdm.module.css";
import { unmappedAnalysisCsvOf } from "./localidadesMdmUnmappedCsv";
import { buildLocalidadesUnmappedReportView, type LocalidadesUnmappedReportView } from "./localidadesMdmUnmappedReportView";
import {
  LOCALIDADES_APPLIED_TITLE,
  LOCALIDADES_NEEDS_CODE_NOTE,
  LOCALIDADES_SOURCE_LABEL,
  LOCALIDADES_NEXT_STEP_TEXT,
  LOCALIDADES_UNMAPPED_BACKUP_INSTRUCTIONS,
  LOCALIDADES_UNMAPPED_CSV_BUTTON_LABEL,
  LOCALIDADES_NULL_GEOMETRY_NOTE,
} from "./localidadesMdmTexts";

const CSV_MIME_TYPE = "text/csv;charset=utf-8";
const CSV_FILE_PREFIX = "localidades-mdm-geometrias";
const ICON_SIZE = 15;
const UNKNOWN_NAME = "sin dato";
const BACKUP_ROWS_LABEL = "Filas guardadas para restaurar";

const LIST_COLUMNS: TableColumn<GeometriaListRef>[] = [
  { header: "Código", cell: (row) => row.code },
  { header: "Nombre", cell: (row) => row.name ?? UNKNOWN_NAME },
  { header: "Detalle", cell: (row) => row.detail ?? "" },
];

const APPLIED_COLUMNS: TableColumn<AppliedLocalidadChoice>[] = [
  { header: "Localidad", cell: (row) => row.code },
  { header: "Nombre de la localidad", cell: (row) => row.localityName ?? UNKNOWN_NAME },
  { header: "Código elegido", cell: (row) => row.chosenCode },
  { header: "Nombre elegido", cell: (row) => row.chosenName ?? UNKNOWN_NAME },
  { header: "Fuente", cell: (row) => LOCALIDADES_SOURCE_LABEL[row.source] },
];

function AppliedChoices({ view }: { view: LocalidadesUnmappedReportView }) {
  if (view.appliedChoices.length === 0) return null;
  return (
    <section className={sharedStyles.section}>
      <SectionTitle>{LOCALIDADES_APPLIED_TITLE}</SectionTitle>
      <RowsTable columns={APPLIED_COLUMNS} rows={view.appliedChoices} rowKey={(row) => row.code} />
    </section>
  );
}

function CsvDownload({ result }: { result: LocalidadesMdmUnmappedResult }) {
  const handleDownload = () => {
    const blob = new Blob([unmappedAnalysisCsvOf(result)], { type: CSV_MIME_TYPE });
    downloadBlob(blob, `${CSV_FILE_PREFIX}-${Date.now()}.csv`);
  };
  return (
    <div className={styles.csvRow}>
      <Button variant={ButtonVariant.SECONDARY} onClick={handleDownload}>
        <Download size={ICON_SIZE} />
        <span>{LOCALIDADES_UNMAPPED_CSV_BUTTON_LABEL}</span>
      </Button>
    </div>
  );
}

function SectionLists({ view }: { view: LocalidadesUnmappedReportView }) {
  return (
    <>
      {view.sections.map((section) => {
        if (section.rows.length === 0) return null;
        return (
          <CollapsibleSection key={section.key} summary={section.summary}>
            {section.key === UNMAPPED_LIST_KEY.WITHOUT_SHAPE && <p className={styles.explanation}>{LOCALIDADES_NEEDS_CODE_NOTE}</p>}
            <RowsTable columns={LIST_COLUMNS} rows={section.rows} rowKey={(row) => row.code} />
          </CollapsibleSection>
        );
      })}
    </>
  );
}

function BackupBlock({ view }: { view: LocalidadesUnmappedReportView }) {
  if (view.revertBackup === null) return null;
  return (
    <RevertBackupSection
      backup={view.revertBackup}
      rows={[{ label: BACKUP_ROWS_LABEL, value: view.revertBackup.rows }]}
      instructions={LOCALIDADES_UNMAPPED_BACKUP_INSTRUCTIONS}
    />
  );
}

export interface LocalidadesMdmUnmappedReportProps {
  result: LocalidadesMdmUnmappedResult;
}

export const LocalidadesMdmUnmappedReport: React.FC<LocalidadesMdmUnmappedReportProps> = ({ result }) => {
  const view = buildLocalidadesUnmappedReportView(result);
  return (
    <div className={sharedStyles.report}>
      <OutcomeBanners banners={view.banners} />
      <KpiCards kpis={view.kpis} />
      {result.counts.rowsWithoutShape > 0 && <p className={styles.explanation}>{LOCALIDADES_NULL_GEOMETRY_NOTE}</p>}
      <ListSection title="Bloqueos para la carga" items={view.blockers} />
      <ListSection title="Privilegios de escritura (información del análisis)" items={view.privilegeInfo} />
      <section className={sharedStyles.section}>
        <SectionTitle>Geometrías de localidades MDM</SectionTitle>
        <SectionLists view={view} />
        <CsvDownload result={result} />
      </section>
      <AppliedChoices view={view} />
      <BackupBlock view={view} />
      {view.refreshStatements.length > 0 && (
        <RefreshSuggestion
          suggestion={{ text: LOCALIDADES_NEXT_STEP_TEXT, statement: view.refreshStatements.join("\n") }}
        />
      )}
      <TimingsSection timings={view.timings} totalSeconds={view.totalSeconds} />
    </div>
  );
};

