import type { RunSession } from "../../cargar-padrones/types";
import { numberOf } from "../../shared/rowMapping";

/** Runs a write whose only result is a count under the given alias. */
export async function writtenCount(session: RunSession, sql: string, alias: string, params?: unknown[]): Promise<number> {
  const result = await session.query(sql, params);
  return numberOf(result.rows[0]?.[alias]);
}

/** A write must touch exactly the rows the analysis classified, or the transaction is rolled back. */
export function assertWrittenCount(label: string, written: number, expected: number): void {
  if (written !== expected) {
    throw new Error(`${label} escritas (${written}) no coinciden con el análisis (${expected}).`);
  }
}
