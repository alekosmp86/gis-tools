import type { LocalidadChange, LocalidadNameRef, LocalidadesMdmCatalogResult } from "../../jobs/localidades-mdm/types";
import { SAMPLE_LIMIT } from "../../jobs/shared/limits";
import type { TableRevertBackup } from "../../jobs/shared/revertBackup";
import type { ReportBannerView, ReportKpiView, TimingItemView } from "../shared/ReportParts";
import type { ListCut } from "../shared/reportCsvRows";
import { listSummaryOf, outcomeBannersOf, timingsViewOf } from "../shared/reportViewParts";
import { LOCAL_LIST_KEY, type LocalListKey } from "./localidadesMdmListKeys";
import { LOCALIDADES_DONE_BANNER, LOCALIDADES_DRY_RUN_BANNER, LOCALIDADES_UNKNOWN_BANNER } from "./localidadesMdmTexts";



export interface LocalidadesMdmReportView {
  banners: ReportBannerView[];
  kpis: ReportKpiView[];
  newCodes: LocalidadNameRef[];
  changed: LocalidadChange[];
  renamed: LocalidadChange[];
  absent: LocalidadNameRef[];
  listSummaries: Record<LocalListKey, string>;
  blockers: string[];
  warnings: string[];
  privilegeInfo: string[];
  stagingBackup: TableRevertBackup | null;
  finalBackup: TableRevertBackup | null;
  refreshStatements: string[];
  timings: TimingItemView[];
  totalSeconds: number;
}

const analysisKpisOf = (result: LocalidadesMdmCatalogResult): ReportKpiView[] => {
  const { counts } = result;
  return [
    { label: "Filas del catálogo", value: counts.catalogRows },
    { label: "Filas de la asignación", value: counts.mappingRows },
    { label: "Códigos en el catálogo", value: counts.codes },
    { label: "Localidades nuevas", value: counts.new },
    { label: "Localidades cambiadas", value: counts.changed },
    { label: "Renombradas", value: counts.renamed },
    { label: "Sin cambios", value: counts.unchanged },
    { label: "En la tabla final y no en los archivos (se mantienen)", value: counts.absent },
  ];
};

const loadKpisOf = (result: LocalidadesMdmCatalogResult): ReportKpiView[] =>
  result.dryRun
    ? []
    : [
        { label: "Filas de staging reemplazadas", value: result.counts.stagingInserted },
        { label: "Localidades insertadas en la tabla final", value: result.counts.inserted },
        { label: "Localidades actualizadas en la tabla final", value: result.counts.updated },
      ];

const shownOf = (rows: readonly unknown[]): number => Math.min(rows.length, SAMPLE_LIMIT);

const summariesOf = (result: LocalidadesMdmCatalogResult): Record<LocalListKey, string> => ({
  [LOCAL_LIST_KEY.NEW]: listSummaryOf("localidades nuevas", shownOf(result.newCodes), result.counts.new),
  [LOCAL_LIST_KEY.CHANGED]: listSummaryOf("localidades cambiadas", shownOf(result.changed), result.counts.changed),
  [LOCAL_LIST_KEY.RENAMED]: listSummaryOf("renombradas", shownOf(result.renamed), result.counts.renamed),
  [LOCAL_LIST_KEY.ABSENT]: listSummaryOf("localidades que se mantienen", shownOf(result.absent), result.counts.absent),
});

export function buildLocalidadesMdmReportView(result: LocalidadesMdmCatalogResult): LocalidadesMdmReportView {
  const { timings, totalSeconds } = timingsViewOf(result.stepTimings);
  return {
    banners: outcomeBannersOf(
      { dryRun: result.dryRun, outcomeUnknown: result.outcomeUnknown, modified: result.targetModified },
      { unknown: LOCALIDADES_UNKNOWN_BANNER, dryRun: LOCALIDADES_DRY_RUN_BANNER, done: LOCALIDADES_DONE_BANNER }
    ),
    kpis: [...analysisKpisOf(result), ...loadKpisOf(result)],
    newCodes: result.newCodes.slice(0, SAMPLE_LIMIT),
    changed: result.changed.slice(0, SAMPLE_LIMIT),
    renamed: result.renamed.slice(0, SAMPLE_LIMIT),
    absent: result.absent.slice(0, SAMPLE_LIMIT),
    listSummaries: summariesOf(result),
    blockers: result.blockers,
    warnings: result.warnings,
    privilegeInfo: result.privilegeInfo,
    stagingBackup: result.stagingBackup ?? null,
    finalBackup: result.finalBackup ?? null,
    refreshStatements: result.refreshStatements,
    timings,
    totalSeconds,
  };
}

/** The closing rows of the CSV: one per list the job or the screen shortened, so the file never hides rows silently. */
export const csvCutsOf = (result: LocalidadesMdmCatalogResult): ListCut[] => [
  { table: "Nuevas", shown: result.newCodes.length, total: result.counts.new, noun: "localidades" },
  { table: "Cambiadas", shown: result.changed.length, total: result.counts.changed, noun: "localidades" },
  { table: "Se mantienen", shown: result.absent.length, total: result.counts.absent, noun: "localidades" },
];
