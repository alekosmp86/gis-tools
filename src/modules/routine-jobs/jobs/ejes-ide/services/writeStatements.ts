import type { RunSession } from "../../cargar-padrones/types";
import { numberOf, textOf, type Row } from "../../shared/rowMapping";
import { namesOf } from "../domain/loadWays";
import { WRITTEN_ALIAS } from "../domain/loadWriteSql";

export const ANALYSIS_CHANGED_MESSAGE = "Los ejes de origen o los tramos de destino cambiaron desde el análisis; vuelva a analizar.";
const MANUAL_SPLIT_NOT_APPLICABLE_MESSAGE =
  "Una división manual no se puede aplicar: su tramo anterior ya no falta en el origen o alguna pieza elegida ya no está disponible. Vuelva a analizar.";

const MOVE_TARGET_MISSING_MESSAGE =
  "Los puntos de acceso se moverían a un reftramo que no existirá después de la carga. Vuelva a analizar.";

const withRefsNote = (message: string, refs: readonly string[]): string =>
  refs.length === 0 ? message : `${message} Tramos: ${refs.join(", ")}.`;

/** The abort message of manual splits the analysis ignores, naming up to `INVALID_MANUAL_SPLIT_REFS_LIMIT` old `reftramo`s. */
export const manualSplitNotApplicableOf = (refs: readonly string[]): string => withRefsNote(MANUAL_SPLIT_NOT_APPLICABLE_MESSAGE, refs);

/** The abort message of move targets no section will hold, naming them as `destino (de origen)`. */
export const moveTargetMissingOf = (targets: readonly string[]): string =>
  `${MOVE_TARGET_MISSING_MESSAGE} Destinos: ${targets.join(", ")}.`;

export function assertWritten(label: string, written: number, expected: number): void {
  if (written !== expected) {
    throw new Error(`Las filas escritas en ${label} (${written}) no coinciden con las esperadas (${expected}).`);
  }
}

const renameChoiceRequiredOf = (idcalle: string): string => `Elija el nombre de la calle ${idcalle} entre los del archivo.`;

/** Fail closed (EJL-31): every accepted street must be a rename candidate, its chosen name one of its file names (the only one when it has one); otherwise the analysis is stale. */
export function assertRenamesAccepted(candidates: readonly Row[], acceptedCount: number): void {
  const accepted = candidates.filter((row) => row.accepted === true);
  if (accepted.length !== acceptedCount) throw new Error(ANALYSIS_CHANGED_MESSAGE);
  accepted.forEach(assertRenameNameOf);
}

function assertRenameNameOf(candidate: Row): void {
  const names = namesOf(candidate);
  const chosen = textOf(candidate.accepted_name);
  if (chosen === null && names.length > 1) throw new Error(renameChoiceRequiredOf(String(candidate.idcalle)));
  if (chosen === null ? names.length !== 1 : !names.includes(chosen)) throw new Error(ANALYSIS_CHANGED_MESSAGE);
}

export async function writtenBy(session: RunSession, sql: string): Promise<number> {
  return numberOf((await session.query(sql)).rows[0]?.[WRITTEN_ALIAS]);
}

/** One pg client: each statement is built from the temp tables of the statements before it. */
export async function runInOrder(session: RunSession, statements: readonly string[]): Promise<void> {
  for (const statement of statements) {
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    await session.query(statement);
  }
}
