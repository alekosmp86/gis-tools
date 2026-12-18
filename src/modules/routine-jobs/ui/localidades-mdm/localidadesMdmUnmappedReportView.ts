import {
  UNMAPPED_LIST_KEY,
  type UnmappedListKey,
} from "../../jobs/localidades-mdm/constants";
import type {
  AppliedLocalidadChoice,
  GeometriaListRef,
  LocalidadesMdmUnmappedResult,
  LocalidadesUnmappedCounts,
} from "../../jobs/localidades-mdm/types";
import { SAMPLE_LIMIT } from "../../jobs/shared/limits";
import type { TableRevertBackup } from "../../jobs/shared/revertBackup";
import type { ReportBannerView, ReportKpiView, TimingItemView } from "../shared/ReportParts";
import { listSummaryOf, outcomeBannersOf, timingsViewOf } from "../shared/reportViewParts";
import {
  LOCALIDADES_APPLIED_KPI,
  LOCALIDADES_DRY_RUN_BANNER,
  LOCALIDADES_UNMAPPED_DONE_BANNER,
  LOCALIDADES_UNMAPPED_UNKNOWN_BANNER,
} from "./localidadesMdmTexts";

interface UnmappedSection {
  key: UnmappedListKey;
  title: string;
  countOf: (counts: LocalidadesUnmappedCounts) => number;
}

export const UNMAPPED_SECTIONS: readonly UnmappedSection[] = [
  { key: UNMAPPED_LIST_KEY.NEW_OFFICIAL, title: "Geometrías oficiales nuevas", countOf: (counts) => counts.newOfficial },
  {
    key: UNMAPPED_LIST_KEY.CHANGED_OFFICIAL,
    title: "Geometrías oficiales cambiadas",
    countOf: (counts) => counts.changedOfficial,
  },
  {
    key: UNMAPPED_LIST_KEY.REPLACED,
    title: "Reemplazadas por una geometría oficial",
    countOf: (counts) => counts.replaced,
  },
  {
    key: UNMAPPED_LIST_KEY.WITHOUT_SHAPE,
    title: "Sin geometría y sin código (hay que elegirla)",
    countOf: (counts) => counts.withoutShape,
  },
  { key: UNMAPPED_LIST_KEY.FILL_INE, title: "Con código sin geometría: se completa desde INE", countOf: (counts) => counts.fillIne },
  {
    key: UNMAPPED_LIST_KEY.NO_SOURCE,
    title: "Con código y sin geometría en ninguna fuente",
    countOf: (counts) => counts.noSource,
  },
];

interface UnmappedSectionView {
  key: UnmappedListKey;
  title: string;
  summary: string;
  rows: GeometriaListRef[];
}

export interface LocalidadesUnmappedReportView {
  banners: ReportBannerView[];
  kpis: ReportKpiView[];
  sections: UnmappedSectionView[];
  appliedChoices: AppliedLocalidadChoice[];
  blockers: string[];
  privilegeInfo: string[];
  revertBackup: TableRevertBackup | null;
  refreshStatements: string[];
  timings: TimingItemView[];
  totalSeconds: number;
}

const analysisKpisOf = (counts: LocalidadesUnmappedCounts): ReportKpiView[] => [
  { label: "Localidades MDM (final)", value: counts.finalRows },
  { label: "Geometrías oficiales nuevas", value: counts.newOfficial },
  { label: "Oficiales cambiadas", value: counts.changedOfficial },
  { label: "Reemplazadas por oficial", value: counts.replaced },
  { label: "Sin geometría y sin código", value: counts.withoutShape },
  { label: "Con código que completaría INE", value: counts.fillIne },
  { label: "Con código sin fuente", value: counts.noSource },
  { label: "Filas sin geometría en la tabla", value: counts.rowsWithoutShape },
];

const loadKpisOf = (counts: LocalidadesUnmappedCounts): ReportKpiView[] => [
  { label: "Filas de localidades actualizadas", value: counts.updated },
  { label: LOCALIDADES_APPLIED_KPI, value: counts.choicesApplied },
  { label: "Geometrías completadas desde INE", value: counts.filledIne },
];

const sectionsOf = (result: LocalidadesMdmUnmappedResult): UnmappedSectionView[] =>
  UNMAPPED_SECTIONS.map((section) => {
    const rows = result.lists[section.key];
    return {
      key: section.key,
      title: section.title,
      summary: listSummaryOf(section.title.toLowerCase(), Math.min(rows.length, SAMPLE_LIMIT), section.countOf(result.counts)),
      rows: rows.slice(0, SAMPLE_LIMIT),
    };
  });

export function buildLocalidadesUnmappedReportView(result: LocalidadesMdmUnmappedResult): LocalidadesUnmappedReportView {
  const { timings, totalSeconds } = timingsViewOf(result.stepTimings);
  return {
    banners: outcomeBannersOf(
      { dryRun: result.dryRun, outcomeUnknown: result.outcomeUnknown, modified: result.targetModified },
      {
        unknown: LOCALIDADES_UNMAPPED_UNKNOWN_BANNER,
        dryRun: LOCALIDADES_DRY_RUN_BANNER,
        done: LOCALIDADES_UNMAPPED_DONE_BANNER,
      }
    ),
    kpis: [...analysisKpisOf(result.counts), ...(result.dryRun ? [] : loadKpisOf(result.counts))],
    sections: sectionsOf(result),
    appliedChoices: result.choicesApplied,
    blockers: result.blockers,
    privilegeInfo: result.privilegeInfo,
    revertBackup: result.revertBackup ?? null,
    refreshStatements: result.refreshStatements,
    timings,
    totalSeconds,
  };
}
