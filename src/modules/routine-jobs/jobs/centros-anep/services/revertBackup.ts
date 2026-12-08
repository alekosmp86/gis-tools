import type { RunSession } from "../../cargar-padrones/types";
import { writeTableRevertBackup, type TableRevertBackup } from "../../shared/revertBackup";
import type { CentrosFinalLayout } from "../types";

export const writeCentrosRevertBackup = (
  session: RunSession,
  final: CentrosFinalLayout,
  expectedRows: number,
  now: Date = new Date()
): Promise<TableRevertBackup> => writeTableRevertBackup(session, final, expectedRows, "centros-anep", now);
