import type { RunSession } from "../../cargar-padrones/types";
import { textOf } from "../../shared/rowMapping";
import type { CandidateSource } from "../constants";
import { buildCandidateEntryCheckSql, type CandidateSourceSpec } from "../domain/candidateSql";
import { choiceEntryBlockersOf } from "../domain/choices";
import { buildApplyChoiceSql as buildChoiceWriteSql } from "../domain/geometriaWriteSql";
import type { AppliedLocalidadChoice, LocalidadChoice } from "../types";
import type { UnmappedResolved } from "./unmappedResolve";

type Row = Record<string, unknown>;

const specOf = (resolved: UnmappedResolved, source: CandidateSource): CandidateSourceSpec => resolved.candidates[source];

/** LM-29: each chosen candidate must exist in its source and have a transformable SRID. Read-only. */
export async function chosenEntryBlockersOf(
  session: RunSession,
  resolved: UnmappedResolved,
  choices: readonly LocalidadChoice[]
): Promise<string[]> {
  const missing: string[] = [];
  const unsupported: string[] = [];
  for (const choice of choices) {
    // One pg client: the checks are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    const result = await session.query(buildCandidateEntryCheckSql(specOf(resolved, choice.source)), [choice.id]);
    const entry = result.rows[0];
    if (entry === undefined) missing.push(choice.code);
    else if (entry.supported !== true) unsupported.push(choice.code);
  }
  return choiceEntryBlockersOf(missing, unsupported);
}

const appliedOf = (row: Row, choice: LocalidadChoice, localityName: string | null): AppliedLocalidadChoice => ({
  code: textOf(row.code) ?? choice.code,
  localityName,
  chosenCode: textOf(row.chosenCode) ?? "",
  chosenName: textOf(row.chosenName),
  source: choice.source,
});

/** LG-13: sets the geometry, the source and the code of each chosen row. Writes, inside the caller's transaction. */
export async function applyChoices(
  session: RunSession,
  resolved: UnmappedResolved,
  choices: readonly LocalidadChoice[],
  localityNames: ReadonlyMap<string, string | null>
): Promise<AppliedLocalidadChoice[]> {
  const applied: AppliedLocalidadChoice[] = [];
  for (const choice of choices) {
    const sql = buildChoiceWriteSql(resolved.final, specOf(resolved, choice.source));
    // One pg client: the writes are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    const result = await session.query(sql, [resolved.geometriaSrid, choice.id, choice.code]);
    applied.push(...result.rows.map((row) => appliedOf(row, choice, localityNames.get(choice.code) ?? null)));
  }
  return applied;
}
