import type { LocalidadesMdmUnmappedResult } from "../../jobs/localidades-mdm/types";
import { toCsv, type CsvRow } from "../../jobs/shared/csvFormat";
import { cutRowsOf, type ListCut } from "../shared/reportCsvRows";
import { UNMAPPED_SECTIONS } from "./localidadesMdmUnmappedReportView";

const CSV_HEADER: CsvRow = ["Sección", "Código", "Nombre", "Detalle"];

const cutsOf = (result: LocalidadesMdmUnmappedResult): ListCut[] =>
  UNMAPPED_SECTIONS.map((section) => ({
    table: section.title,
    shown: result.lists[section.key].length,
    total: section.countOf(result.counts),
    noun: "localidades",
  }));

/** The unmapped analysis as one flat CSV, one block per list, with a marker for every list the job shortened. */
export function unmappedAnalysisCsvOf(result: LocalidadesMdmUnmappedResult): string {
  const rows: CsvRow[] = UNMAPPED_SECTIONS.flatMap((section) =>
    result.lists[section.key].map((reference): CsvRow => [section.title, reference.code, reference.name, reference.detail])
  );
  return toCsv([CSV_HEADER, ...rows, ...cutRowsOf(cutsOf(result), CSV_HEADER.length)]);
}
