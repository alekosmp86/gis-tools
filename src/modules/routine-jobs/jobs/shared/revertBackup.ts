import { rm } from "node:fs/promises";
import path from "node:path";
import {
  isExistingFileError,
  revertBackupError,
  safeIdentifier,
  SQL_PREAMBLE,
  stampOf,
  syncedSize,
  writeGzipText,
} from "../actualizar-padron/services/revertBackup";
import {
  ensureDownloadDirectory,
  registerDownload,
  downloadDirectory,
} from "./downloadStore";
import type { RunSession } from "../cargar-padrones/types";
import type { TableLayout } from "../actualizar-padron/domain/layouts";
import {
  buildRevertHeadSql,
  buildRevertInsertHead,
  buildRevertPageSql,
  REVERT_ROW_COLUMNS,
  REVERT_TAIL_SQL,
  type RevertTarget,
} from "./revertSql";

const REVERT_PAGE_SIZE = 500;

export interface TableRevertBackup {
  token: string;
  fileName: string;
  bytes: number;
  rows: number;
}

export interface RevertTally {
  rows: number;
}

type RevertLines = (tally: RevertTally) => AsyncGenerator<string>;

const revertFileName = (label: string, target: TableLayout, now: Date): string =>
  `${label}-revert-${safeIdentifier(target.schema)}-${safeIdentifier(target.table)}-${stampOf(now)}.sql.gz`;

async function* revertChunks(session: RunSession, target: RevertTarget, tally: RevertTally): AsyncGenerator<string> {
  for (const line of [...SQL_PREAMBLE, ...buildRevertHeadSql(target)]) yield `${line}\n`;
  let cursor: string | undefined;
  for (;;) {
    // Keyset pages: each one is read after the previous was written, so the table is never held in memory.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const page = await session.query(
      buildRevertPageSql(target, REVERT_PAGE_SIZE, cursor !== undefined),
      cursor === undefined ? [] : [cursor]
    );
    if (page.rows.length === 0) break;
    const lines = page.rows.map((row) => String(row[REVERT_ROW_COLUMNS.LINE]));
    yield `${buildRevertInsertHead(target)}\n${lines.join(",\n")};\n`;
    tally.rows += page.rows.length;
    cursor = String(page.rows[page.rows.length - 1][REVERT_ROW_COLUMNS.CURSOR]);
  }
  yield `${REVERT_TAIL_SQL}\n`;
}

async function writeAndRegister(
  lines: RevertLines,
  expectedRows: number,
  file: { fileName: string; filePath: string }
): Promise<TableRevertBackup> {
  await ensureDownloadDirectory();
  const tally: RevertTally = { rows: 0 };
  await writeGzipText(lines(tally), file.filePath);
  const bytes = await syncedSize(file.filePath);
  if (tally.rows !== expectedRows) {
    throw new Error(`el respaldo tiene ${tally.rows} filas y la tabla final ${expectedRows}`);
  }
  const token = await registerDownload({ filePath: file.filePath, fileName: file.fileName, bytes });
  return { token, fileName: file.fileName, bytes, rows: tally.rows };
}

/** Writes a gzip revert SQL from a line generator, checks its row count and registers it. Any failure leaves no file behind. */
export async function writeRevertFile(
  label: string,
  target: TableLayout,
  expectedRows: number,
  lines: RevertLines,
  now: Date = new Date()
): Promise<TableRevertBackup> {
  const fileName = revertFileName(label, target, now);
  const filePath = path.join(downloadDirectory(), fileName);
  try {
    return await writeAndRegister(lines, expectedRows, { fileName, filePath });
  } catch (error: unknown) {
    if (!isExistingFileError(error)) await rm(filePath, { force: true }).catch(() => undefined);
    throw revertBackupError(error);
  }
}

/** Writes the gzip SQL that restores the previous rows of a table. Any failure leaves no file behind. */
export function writeTableRevertBackup(
  session: RunSession,
  target: RevertTarget,
  expectedRows: number,
  label: string,
  now: Date = new Date()
): Promise<TableRevertBackup> {
  return writeRevertFile(label, target, expectedRows, (tally) => revertChunks(session, target, tally), now);
}
