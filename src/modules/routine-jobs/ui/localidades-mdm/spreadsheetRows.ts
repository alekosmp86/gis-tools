import { headerIssuesOf } from "../../jobs/localidades-mdm/domain/validation";
import type { RawCell, RawRow } from "../../jobs/localidades-mdm/types";
import { LOCALIDADES_EMPTY_FILE_MESSAGE } from "./localidadesMdmTexts";

export type SheetMatrix = ReadonlyArray<ReadonlyArray<unknown>>;

export interface SpreadsheetRows {
  headers: string[];
  rows: RawRow[];
}

const cellOf = (value: unknown): RawCell => {
  if (value === null || value === undefined) return null;
  return typeof value === "number" ? value : String(value);
};

/** Keys each data row by the expected header names, matched case-insensitively; a missing header leaves its cells empty. */
export function spreadsheetRowsOf(matrix: SheetMatrix, expectedHeaders: readonly string[]): SpreadsheetRows {
  const headers = (matrix[0] ?? []).map((cell) => String(cell ?? "").trim());
  const columns = expectedHeaders.map((header) => ({
    header,
    index: headers.findIndex((candidate) => candidate.toLowerCase() === header.toLowerCase()),
  }));
  const rows = matrix.slice(1).map((cells) =>
    Object.fromEntries(columns.map(({ header, index }) => [header, index < 0 ? null : cellOf(cells[index])]))
  );
  return { headers, rows };
}

/** The first problem that stops a file from being used, or null when it can be sent. */
export function sourceProblemOf(
  fileLabel: string,
  spreadsheet: SpreadsheetRows,
  expectedHeaders: readonly string[]
): string | null {
  const [headerIssue] = headerIssuesOf(fileLabel, spreadsheet.headers, expectedHeaders);
  if (headerIssue !== undefined) return headerIssue;
  return spreadsheet.rows.length === 0 ? LOCALIDADES_EMPTY_FILE_MESSAGE : null;
}

const SPREADSHEET_PATTERN = /\.xlsx?$/i;

export const isSpreadsheetFileName = (fileName: string): boolean => SPREADSHEET_PATTERN.test(fileName);
