import type { PlanFtthKmlExport, PlanFtthResult } from "../../jobs/plan-ftth/types";
import type { TableRevertBackup } from "../../jobs/shared/revertBackup";
import { textOrNoData } from "../shared/reportFormat";
import type { ReportBannerView, ReportKpiView, TimingItemView } from "../shared/ReportParts";
import { outcomeBannersOf, timingsViewOf } from "../shared/reportViewParts";
import { PLAN_FTTH_DONE_BANNER, PLAN_FTTH_DRY_RUN_BANNER, PLAN_FTTH_UNKNOWN_BANNER } from "./planFtthTexts";

export interface PlanFtthPlacemarkRow {
  key: string;
  conca: string;
  description: string;
}

export interface PlanFtthReportView {
  banners: ReportBannerView[];
  tableSummary: string;
  kpis: ReportKpiView[];
  placemarkRows: PlanFtthPlacemarkRow[];
  blockers: string[];
  warnings: string[];
  backup: TableRevertBackup | null;
  kmlExport: PlanFtthKmlExport | null;
  timings: TimingItemView[];
  totalSeconds: number;
}

const placemarkRowsOf = (result: PlanFtthResult): PlanFtthPlacemarkRow[] =>
  result.placemarks.map((placemark, index) => ({
    key: `${index}`,
    conca: placemark.conca,
    description: textOrNoData(placemark.description),
  }));

const tableStateTextOf = (result: PlanFtthResult): string | null => {
  if (result.tableExisted) return "ya existía";
  if (result.tableCreated) return "creada en esta carga";
  if (result.tableWouldBeCreated) return "se crearía";
  return null;
};

const tableSummaryOf = (result: PlanFtthResult): string => {
  const state = tableStateTextOf(result);
  return state === null ? `Tabla ${result.table}.` : `Tabla ${result.table}: ${state}.`;
};

export function buildPlanFtthReportView(result: PlanFtthResult): PlanFtthReportView {
  const { timings, totalSeconds } = timingsViewOf(result.stepTimings);
  return {
    banners: outcomeBannersOf(
      { dryRun: result.dryRun, outcomeUnknown: result.outcomeUnknown, modified: result.targetModified },
      { unknown: PLAN_FTTH_UNKNOWN_BANNER, dryRun: PLAN_FTTH_DRY_RUN_BANNER, done: PLAN_FTTH_DONE_BANNER }
    ),
    tableSummary: tableSummaryOf(result),
    kpis: [
      { label: "Placemarks en el KML", value: result.placemarks.length },
      { label: "Filas antes de la carga", value: result.rowsBefore },
      { label: "Filas insertadas", value: result.inserted },
    ],
    placemarkRows: placemarkRowsOf(result),
    blockers: result.blockers,
    warnings: result.warnings,
    backup: result.backup ?? null,
    kmlExport: result.kmlExport ?? null,
    timings,
    totalSeconds,
  };
}
