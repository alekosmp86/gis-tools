import { LOCALIDAD_COLUMN, LOCALIDAD_COMPARED_COLUMNS, type LocalidadDataColumn } from "../constants";
import type { LocalidadAnalysis, LocalidadChange, LocalidadRecord } from "../types";

const changedColumnsOf = (existing: LocalidadRecord, incoming: LocalidadRecord): LocalidadDataColumn[] =>
  LOCALIDAD_COMPARED_COLUMNS.filter((column) => existing[column] !== incoming[column]);

const changeOf = (existing: LocalidadRecord, incoming: LocalidadRecord, columns: LocalidadDataColumn[]): LocalidadChange => ({
  code: incoming[LOCALIDAD_COLUMN.CODE] ?? "",
  name: incoming[LOCALIDAD_COLUMN.NAME],
  previousName: existing[LOCALIDAD_COLUMN.NAME],
  columns,
});

const refOf = (record: LocalidadRecord) => ({ code: record[LOCALIDAD_COLUMN.CODE] ?? "", name: record[LOCALIDAD_COLUMN.NAME] });

/** Compares the file records with the final table by code, null-safe. Codes only in the table are kept and reported. */
export function classifyLocalidades(
  current: readonly LocalidadRecord[],
  incoming: readonly LocalidadRecord[]
): LocalidadAnalysis {
  const currentByCode = new Map(current.map((record) => [record[LOCALIDAD_COLUMN.CODE] ?? "", record]));
  const incomingCodes = new Set(incoming.map((record) => record[LOCALIDAD_COLUMN.CODE] ?? ""));
  const analysis: LocalidadAnalysis = { unchanged: 0, newCodes: [], changed: [], absent: [] };
  for (const record of incoming) {
    const existing = currentByCode.get(record[LOCALIDAD_COLUMN.CODE] ?? "");
    if (existing === undefined) {
      analysis.newCodes.push(refOf(record));
      continue;
    }
    const columns = changedColumnsOf(existing, record);
    if (columns.length === 0) analysis.unchanged += 1;
    else analysis.changed.push(changeOf(existing, record, columns));
  }
  analysis.absent = current.filter((record) => !incomingCodes.has(record[LOCALIDAD_COLUMN.CODE] ?? "")).map(refOf);
  return analysis;
}

export const renamedOf = (changes: readonly LocalidadChange[]): LocalidadChange[] =>
  changes.filter((change) => change.columns.includes(LOCALIDAD_COLUMN.NAME));
