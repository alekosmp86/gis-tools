"use client";

import React from "react";
import { Download } from "lucide-react";
import { Button } from "@/ui-kit/components/ui/Button";
import { ButtonVariant } from "@/ui-kit/types/ui";
import type { LocalidadChange, LocalidadNameRef, LocalidadesMdmCatalogResult } from "../../jobs/localidades-mdm/types";
import { CollapsibleSection } from "../shared/CollapsibleSection";
import { downloadBlob } from "../shared/downloadBlob";
import {
  KpiCards,
  ListSection,
  OutcomeBanners,
  RowsTable,
  SectionTitle,
  TimingsSection,
  WarningsSection,
  type TableColumn,
} from "../shared/ReportParts";
import { RefreshSuggestion } from "../shared/RefreshSuggestion";
import { RevertBackupSection } from "../shared/RevertBackupSection";
import sharedStyles from "../shared/ReportShared.module.css";
import styles from "./LocalidadesMdm.module.css";
import { analysisCsvOf } from "./localidadesMdmCsv";
import { buildLocalidadesMdmReportView, type LocalidadesMdmReportView } from "./localidadesMdmReportView";
import {
  LOCALIDADES_BACKUP_INSTRUCTIONS,
  LOCALIDADES_CSV_BUTTON_LABEL,
  LOCALIDADES_NEXT_STEP_TEXT,
} from "./localidadesMdmTexts";

const CSV_MIME_TYPE = "text/csv;charset=utf-8";
const CSV_FILE_PREFIX = "localidades-mdm-analisis";
const ICON_SIZE = 15;
const UNKNOWN_NAME = "sin dato";

const NAME_COLUMNS: TableColumn<LocalidadNameRef>[] = [
  { header: "Código", cell: (row) => row.code },
  { header: "Nombre", cell: (row) => row.name ?? UNKNOWN_NAME },
];

const CHANGE_COLUMNS: TableColumn<LocalidadChange>[] = [
  { header: "Código", cell: (row) => row.code },
  { header: "Nombre anterior", cell: (row) => row.previousName ?? UNKNOWN_NAME },
  { header: "Nombre", cell: (row) => row.name ?? UNKNOWN_NAME },
  { header: "Columnas que cambian", cell: (row) => row.columns.join(", ") },
];

const BACKUP_ROWS_LABEL = "Filas guardadas para restaurar";

function CsvDownload({ result }: { result: LocalidadesMdmCatalogResult }) {
  const handleDownload = () => {
    const blob = new Blob([analysisCsvOf(result)], { type: CSV_MIME_TYPE });
    downloadBlob(blob, `${CSV_FILE_PREFIX}-${Date.now()}.csv`);
  };
  return (
    <div className={styles.csvRow}>
      <Button variant={ButtonVariant.SECONDARY} onClick={handleDownload}>
        <Download size={ICON_SIZE} />
        <span>{LOCALIDADES_CSV_BUTTON_LABEL}</span>
      </Button>
    </div>
  );
}

function ChangeLists({ view }: { view: LocalidadesMdmReportView }) {
  return (
    <>
      {view.newCodes.length > 0 && (
        <CollapsibleSection summary={view.listSummaries.new}>
          <RowsTable columns={NAME_COLUMNS} rows={view.newCodes} rowKey={(row) => row.code} />
        </CollapsibleSection>
      )}
      {view.changed.length > 0 && (
        <CollapsibleSection summary={view.listSummaries.changed}>
          <RowsTable columns={CHANGE_COLUMNS} rows={view.changed} rowKey={(row) => row.code} />
        </CollapsibleSection>
      )}
      {view.renamed.length > 0 && (
        <CollapsibleSection summary={view.listSummaries.renamed}>
          <RowsTable columns={CHANGE_COLUMNS} rows={view.renamed} rowKey={(row) => row.code} />
        </CollapsibleSection>
      )}
      {view.absent.length > 0 && (
        <CollapsibleSection summary={view.listSummaries.absent}>
          <RowsTable columns={NAME_COLUMNS} rows={view.absent} rowKey={(row) => row.code} />
        </CollapsibleSection>
      )}
    </>
  );
}

function BackupBlocks({ view }: { view: LocalidadesMdmReportView }) {
  return (
    <>
      {view.stagingBackup !== null && (
        <RevertBackupSection
          backup={view.stagingBackup}
          rows={[{ label: `${BACKUP_ROWS_LABEL} (staging)`, value: view.stagingBackup.rows }]}
          instructions={LOCALIDADES_BACKUP_INSTRUCTIONS}
        />
      )}
      {view.finalBackup !== null && (
        <RevertBackupSection
          backup={view.finalBackup}
          rows={[{ label: `${BACKUP_ROWS_LABEL} (tabla final)`, value: view.finalBackup.rows }]}
          instructions={LOCALIDADES_BACKUP_INSTRUCTIONS}
        />
      )}
    </>
  );
}

export interface LocalidadesMdmCatalogReportProps {
  result: LocalidadesMdmCatalogResult;
}

export const LocalidadesMdmCatalogReport: React.FC<LocalidadesMdmCatalogReportProps> = ({ result }) => {
  const view = buildLocalidadesMdmReportView(result);
  return (
    <div className={sharedStyles.report}>
      <OutcomeBanners banners={view.banners} />
      <KpiCards kpis={view.kpis} />
      <ListSection title="Bloqueos para la carga" items={view.blockers} />
      <ListSection title="Privilegios de escritura (información del análisis)" items={view.privilegeInfo} />
      <WarningsSection warnings={view.warnings} />
      <section className={sharedStyles.section}>
        <SectionTitle>Localidades</SectionTitle>
        <ChangeLists view={view} />
        <CsvDownload result={result} />
      </section>
      <BackupBlocks view={view} />
      {view.refreshStatements.length > 0 && (
        <RefreshSuggestion
          suggestion={{ text: LOCALIDADES_NEXT_STEP_TEXT, statement: view.refreshStatements.join("\n") }}
        />
      )}
      <TimingsSection timings={view.timings} totalSeconds={view.totalSeconds} />
    </div>
  );
};
