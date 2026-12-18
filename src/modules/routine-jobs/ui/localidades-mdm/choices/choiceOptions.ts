import type { SearchableSelectOption } from "@/ui-kit/components/SearchableSelect";
import { candidatesOfDepartment, rankCandidates, suggestedCandidatesOf } from "../../../jobs/localidades-mdm/domain/candidateRanking";
import type { LocalidadCandidate, LocalidadNameRef } from "../../../jobs/localidades-mdm/types";
import { LOCALIDADES_CHOICE_SUGGESTED_TAG, LOCALIDADES_SOURCE_LABEL } from "../localidadesMdmTexts";

const NO_DATA = "sin dato";

const candidateKeyOf = (candidate: Pick<LocalidadCandidate, "source" | "id">): string =>
  `${candidate.source}:${candidate.id}`;

/** What the picker shows of a candidate: its name, code, department and source. */
export const candidateLabelOf = (candidate: LocalidadCandidate): string =>
  `${candidate.name ?? NO_DATA}, código ${candidate.code}, ${candidate.department ?? NO_DATA} (${LOCALIDADES_SOURCE_LABEL[candidate.source]})`;

export interface CandidateOptions {
  options: SearchableSelectOption[];
  candidateByName: ReadonlyMap<string, LocalidadCandidate>;
  /** The option name of a candidate, for marking it as the chosen one. */
  nameOf: (candidate: LocalidadCandidate) => string | undefined;
}

/**
 * The picker's options for one locality: its department's candidates only, unless every department is shown; the suggested ones
 * first, highlighted with their tag, then the rest by name. The option name is the label (so the search matches what is shown); a
 * label shared by two candidates is told apart by its source and id.
 */
export function candidateOptionsOf(
  locality: LocalidadNameRef,
  candidates: readonly LocalidadCandidate[],
  allDepartments: boolean
): CandidateOptions {
  const shown = allDepartments ? candidates : candidatesOfDepartment(locality, candidates);
  const suggested = new Set(suggestedCandidatesOf(locality, shown));
  const ranked = rankCandidates(locality, shown, suggested);
  const labelCounts = new Map<string, number>();
  for (const candidate of ranked) {
    const label = candidateLabelOf(candidate);
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  }
  const entries = ranked.map((candidate) => {
    const label = candidateLabelOf(candidate);
    const name = (labelCounts.get(label) ?? 0) > 1 ? `${label} [${candidateKeyOf(candidate)}]` : label;
    return { name, label, badge: suggested.has(candidate) ? LOCALIDADES_CHOICE_SUGGESTED_TAG : undefined, candidate };
  });
  const nameByKey = new Map(entries.map((entry) => [candidateKeyOf(entry.candidate), entry.name]));
  return {
    options: entries.map(({ name, label, badge }) => ({ name, label, badge })),
    candidateByName: new Map(entries.map((entry) => [entry.name, entry.candidate])),
    nameOf: (candidate) => nameByKey.get(candidateKeyOf(candidate)),
  };
}