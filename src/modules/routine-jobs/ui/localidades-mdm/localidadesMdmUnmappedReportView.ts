import {
  UNMAPPED_LIST_KEY,
  type UnmappedListKey,
} from "../../jobs/localidades-mdm/constants";
import type {
  LocalidadNameRef,
  LocalidadesMdmUnmappedResult,
  LocalidadesUnmappedCounts,
} from "../../jobs/localidades-mdm/types";
import { SAMPLE_LIMIT } from "../../jobs/shared/limits";
import type { TableRevertBackup } from "../../jobs/shared/revertBackup";
import type { ReportBannerView, ReportKpiView, TimingItemView } from "../shared/ReportParts";
import { listSummaryOf, outcomeBannersOf, timingsViewOf } from "../shared/reportViewParts";
import {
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
  { key: UNMAPPED_LIST_KEY.NEW, title: "Localidades nuevas sin mapeo", countOf: (counts) => counts.newUnmapped },
  {
    key: UNMAPPED_LIST_KEY.IN_VIEWS,
    title: "Ya tienen código en una vista (bloquean la carga)",
    countOf: (counts) => counts.inViews,
  },
  {
    key: UNMAPPED_LIST_KEY.NOT_IN_FINAL,
    title: "Sin mapeo y fuera de la tabla final (se mantienen)",
    countOf: (counts) => counts.notInFinal,
  },
  { key: UNMAPPED_LIST_KEY.GEOMETRY_INE, title: "Geometría que completaría INE", countOf: (counts) => counts.geometryIne },
  {
    key: UNMAPPED_LIST_KEY.GEOMETRY_CORREO,
    title: "Geometría que completaría Correo",
    countOf: (counts) => counts.geometryCorreo,
  },
  {
    key: UNMAPPED_LIST_KEY.GEOMETRY_NONE,
    title: "Con localidad_codigo_cnv y sin geometría en INE ni Correo",
    countOf: (counts) => counts.geometryNone,
  },
  {
    key: UNMAPPED_LIST_KEY.WITHOUT_CODE,
    title: "Sin geometría y sin localidad_codigo_cnv (hay que elegir el código)",
    countOf: (counts) => counts.withoutCode,
  },
];

interface UnmappedSectionView {
  key: UnmappedListKey;
  title: string;
  summary: string;
  rows: LocalidadNameRef[];
}

export interface LocalidadesUnmappedReportView {
  banners: ReportBannerView[];
  kpis: ReportKpiView[];
  sections: UnmappedSectionView[];
  blockers: string[];
  privilegeInfo: string[];
  revertBackup: TableRevertBackup | null;
  refreshStatements: string[];
  timings: TimingItemView[];
  totalSeconds: number;
}

const analysisKpisOf = (counts: LocalidadesUnmappedCounts): ReportKpiView[] => [
  { label: "Filas de la tabla sin mapeo", value: counts.sinMapeoRows },
  { label: "Localidades nuevas sin mapeo", value: counts.newUnmapped },
  { label: "Ya en una vista (bloquean la carga)", value: counts.inViews },
  { label: "Fuera de la tabla final (se mantienen)", value: counts.notInFinal },
  { label: "Geometría que completaría INE", value: counts.geometryIne },
  { label: "Geometría que completaría Correo", value: counts.geometryCorreo },
  { label: "Sin fuente de geometría", value: counts.geometryNone },
  { label: "Sin código ni geometría", value: counts.withoutCode },
];

const loadKpisOf = (counts: LocalidadesUnmappedCounts): ReportKpiView[] => [
  { label: "Localidades insertadas en sin mapeo", value: counts.inserted },
  { label: "Geometrías completadas desde INE", value: counts.filledIne },
  { label: "Geometrías completadas desde Correo", value: counts.filledCorreo },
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
    blockers: result.blockers,
    privilegeInfo: result.privilegeInfo,
    revertBackup: result.revertBackup ?? null,
    refreshStatements: result.refreshStatements,
    timings,
    totalSeconds,
  };
}
