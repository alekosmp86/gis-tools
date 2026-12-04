import {
  NO_HIGHLIGHT,
  highlightAfterArrow,
  highlightAfterFilter,
} from "./searchableNavigation";

export { NO_HIGHLIGHT, highlightAfterArrow };
export const FIRST_PROFILE_INDEX = 1;
const NEW_CONNECTION_INDEX = 0;
const NEW_CONNECTION_ID = "";

/**
 * Highlight to apply after the query changes: the first match for a non-blank query with matches,
 * otherwise nothing.
 */
export function highlightAfterQuery(query: string, matchCount: number): number {
  return highlightAfterFilter(FIRST_PROFILE_INDEX, query, matchCount);
}

/**
 * Profile id Enter should select: null when nothing is highlighted, "" for the "new connection"
 * option, otherwise the id of the highlighted profile.
 */
export function resolveEnterSelection(
  activeIndex: number,
  matchingProfiles: ReadonlyArray<{ id: string }>,
): string | null {
  if (activeIndex === NO_HIGHLIGHT) {
    return null;
  }
  if (activeIndex === NEW_CONNECTION_INDEX) {
    return NEW_CONNECTION_ID;
  }
  return matchingProfiles[activeIndex - FIRST_PROFILE_INDEX].id;
}
