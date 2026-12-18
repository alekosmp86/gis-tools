import type { LocalidadCandidate, LocalidadNameRef } from "../types";

const NON_ALPHANUMERIC = /[^A-Z0-9]+/;
const DEPARTMENT_LENGTH = 2;
const DIACRITICS = /\p{M}/gu;

/** The words of a name for whole-word comparison: upper case, no accents, punctuation dropped. */
function normalizedWordsOf(name: string | null): string[] {
  return (name ?? "")
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .toUpperCase()
    .split(NON_ALPHANUMERIC)
    .filter((word) => word !== "");
}

function containsWordSequence(longer: readonly string[], shorter: readonly string[]): boolean {
  if (shorter.length === 0 || shorter.length > longer.length) return false;
  for (let start = 0; start + shorter.length <= longer.length; start += 1) {
    if (shorter.every((word, offset) => longer[start + offset] === word)) return true;
  }
  return false;
}

const departmentOf = (code: string): string => code.slice(0, DEPARTMENT_LENGTH).toUpperCase();

/** The candidates of the locality's department: the same two-letter prefix as the locality code. */
export function candidatesOfDepartment(locality: LocalidadNameRef, candidates: readonly LocalidadCandidate[]): LocalidadCandidate[] {
  return candidates.filter((candidate) => departmentOf(candidate.code) === departmentOf(locality.code));
}

/** A candidate suggests the locality when it is in the same department and one whole-word name contains the other. */
export function isSuggestedCandidate(locality: LocalidadNameRef, candidate: LocalidadCandidate): boolean {
  const localityWords = normalizedWordsOf(locality.name);
  const candidateWords = normalizedWordsOf(candidate.name);
  if (localityWords.length === 0 || candidateWords.length === 0) return false;
  if (departmentOf(locality.code) !== departmentOf(candidate.code)) return false;
  return containsWordSequence(localityWords, candidateWords) || containsWordSequence(candidateWords, localityWords);
}

/** Every candidate that suggests the locality; all of them are highlighted, none is chosen. */
export function suggestedCandidatesOf(locality: LocalidadNameRef, candidates: readonly LocalidadCandidate[]): LocalidadCandidate[] {
  return candidates.filter((candidate) => isSuggestedCandidate(locality, candidate));
}

const byName = (first: LocalidadCandidate, second: LocalidadCandidate): number =>
  (first.name ?? "").localeCompare(second.name ?? "", "es") ||
  first.source.localeCompare(second.source) ||
  first.id.localeCompare(second.id, "es", { numeric: true });

/** Group 0: suggested; group 1: same department; group 2: the rest. */
const groupOf = (locality: LocalidadNameRef, candidate: LocalidadCandidate, suggested: ReadonlySet<LocalidadCandidate>): number => {
  if (suggested.has(candidate)) return 0;
  return departmentOf(candidate.code) === departmentOf(locality.code) ? 1 : 2;
};

/** Every candidate, nothing dropped: the suggested ones, then the same department's, then the rest; each group alphabetical by name. */
export function rankCandidates(
  locality: LocalidadNameRef,
  candidates: readonly LocalidadCandidate[],
  suggested: ReadonlySet<LocalidadCandidate> = new Set(suggestedCandidatesOf(locality, candidates))
): LocalidadCandidate[] {
  return [...candidates].sort(
    (first, second) => groupOf(locality, first, suggested) - groupOf(locality, second, suggested) || byName(first, second)
  );
}
