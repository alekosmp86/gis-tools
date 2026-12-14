import type { SheetMatrix } from "./spreadsheetRows";

/** SheetJS is loaded only when a file is read, so the other pages do not pay for it. */
export async function readSpreadsheetMatrix(file: File): Promise<SheetMatrix> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = firstSheetName === undefined ? undefined : workbook.Sheets[firstSheetName];
  if (sheet === undefined) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, blankrows: false });
}
