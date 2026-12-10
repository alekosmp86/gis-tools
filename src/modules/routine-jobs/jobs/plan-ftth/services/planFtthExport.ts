import { randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isExistingFileError, syncedSize } from "../../actualizar-padron/services/revertBackup";
import { ensureDownloadDirectory, registerDownload } from "../../shared/downloadStore";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import type { RunSession } from "../../cargar-padrones/types";
import { textOf, type Row } from "../../shared/rowMapping";
import { buildPlanFtthKml, type PlanFtthKmlRow } from "../domain/kmlWriter";
import { buildExportSql } from "../domain/tableSql";
import type { PlanFtthKmlExport } from "../types";

const EXPORT_FILE_PREFIX = "plan-ftth-export";
const EXPORT_FILE_MODE = 0o600;

const kmlRowOf = (row: Row): PlanFtthKmlRow => ({
  conca: String(row.conca),
  fuente_geom: textOf(row.fuente_geom),
  kml: String(row.kml),
});

const planFtthKmlFileNameOf = (year: string): string => `Plan_FTTH_${year}.kml`;

/** Writes the KML of the loaded year to a private server file and registers it for download. Any failure leaves no file behind. */
export async function writePlanFtthExport(session: RunSession, target: TableLayout, year: string): Promise<PlanFtthKmlExport> {
  const result = await session.query(buildExportSql(target), [year]);
  const rows = result.rows.map(kmlRowOf);
  const content = buildPlanFtthKml(`Plan FTTH ${year}`, rows);
  const directory = await ensureDownloadDirectory();
  const fileName = planFtthKmlFileNameOf(year);
  const filePath = path.join(directory, `${EXPORT_FILE_PREFIX}-${randomUUID()}.kml`);
  try {
    await writeFile(filePath, content, { flag: "wx", mode: EXPORT_FILE_MODE });
    const bytes = await syncedSize(filePath);
    const token = await registerDownload({ filePath, fileName, bytes });
    return { token, fileName, bytes, placemarks: rows.length };
  } catch (error: unknown) {
    if (!isExistingFileError(error)) await rm(filePath, { force: true }).catch(() => undefined);
    throw error;
  }
}
