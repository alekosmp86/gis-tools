import type { LocalidadesMdmCatalogResult } from "../../jobs/localidades-mdm/types";
import { toCsv, type CsvRow } from "../../jobs/shared/csvFormat";
import { cutRowsOf } from "../shared/reportCsvRows";
import { csvCutsOf } from "./localidadesMdmReportView";

const CSV_HEADER: CsvRow = ["Sección", "Código", "Nombre anterior", "Nombre", "Columnas que cambian"];

/** The analysis as one flat CSV: the new, changed and kept localities, with the cut markers. */
export function analysisCsvOf(result: LocalidadesMdmCatalogResult): string {
  const rows: CsvRow[] = [
    ...result.newCodes.map((reference): CsvRow => ["Nueva", reference.code, null, reference.name, null]),
    ...result.changed.map((change): CsvRow => ["Cambiada", change.code, change.previousName, change.name, change.columns.join(" ")]),
    ...result.absent.map((reference): CsvRow => ["Se mantiene", reference.code, null, reference.name, null]),
  ];
  return toCsv([CSV_HEADER, ...rows, ...cutRowsOf(csvCutsOf(result), CSV_HEADER.length)]);
}
