"use client";

import React from "react";
import type { PlanFtthResult } from "../../jobs/plan-ftth/types";
import { CollapsibleSection } from "../shared/CollapsibleSection";
import {
  KpiCards,
  ListSection,
  OutcomeBanners,
  RowsTable,
  TimingsSection,
  WarningsSection,
  type TableColumn,
} from "../shared/ReportParts";
import { RevertBackupSection } from "../shared/RevertBackupSection";
import sharedStyles from "../shared/ReportShared.module.css";
import { PlanFtthKmlSection } from "./PlanFtthKmlSection";
import { buildPlanFtthReportView, type PlanFtthPlacemarkRow } from "./planFtthReportView";
import { PLAN_FTTH_BACKUP_INSTRUCTIONS, PLAN_FTTH_BLOCKERS_TITLE, PLAN_FTTH_PLACEMARKS_TITLE } from "./planFtthTexts";

const PLACEMARK_COLUMNS: TableColumn<PlanFtthPlacemarkRow>[] = [
  { header: "conca", cell: (row) => row.conca },
  { header: "Descripción", cell: (row) => row.description },
];

export interface PlanFtthReportProps {
  result: PlanFtthResult;
}

export const PlanFtthReport: React.FC<PlanFtthReportProps> = ({ result }) => {
  const view = buildPlanFtthReportView(result);
  return (
    <div className={sharedStyles.report}>
      <OutcomeBanners banners={view.banners} />
      <p className={sharedStyles.hint}>{view.tableSummary}</p>
      <KpiCards kpis={view.kpis} />
      <ListSection title={PLAN_FTTH_BLOCKERS_TITLE} items={view.blockers} />
      <WarningsSection warnings={view.warnings} />
      {view.placemarkRows.length > 0 && (
        <CollapsibleSection summary={`${PLAN_FTTH_PLACEMARKS_TITLE} (${view.placemarkRows.length})`}>
          <RowsTable columns={PLACEMARK_COLUMNS} rows={view.placemarkRows} rowKey={(row) => row.key} />
        </CollapsibleSection>
      )}
      {view.backup !== null && (
        <RevertBackupSection
          backup={view.backup}
          rows={[{ label: "Filas guardadas para restaurar", value: view.backup.rows }]}
          instructions={PLAN_FTTH_BACKUP_INSTRUCTIONS}
        />
      )}
      {view.kmlExport !== null && <PlanFtthKmlSection kmlExport={view.kmlExport} />}
      <TimingsSection timings={view.timings} totalSeconds={view.totalSeconds} />
    </div>
  );
};
