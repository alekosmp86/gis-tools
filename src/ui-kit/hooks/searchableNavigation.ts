export const NO_HIGHLIGHT = -1;
const FIRST_OPTION_INDEX = 0;

/**
 * Highlight to apply after the query changes: the first match for a non-blank query with matches,
 * otherwise nothing. `firstMatchIndex` is the option index of the first filtered item (after any pinned options).
 */
export function highlightAfterFilter(firstMatchIndex: number, query: string, matchCount: number): number {
  return query.trim().length > 0 && matchCount > 0 ? firstMatchIndex : NO_HIGHLIGHT;
}

/**
 * Next highlight for an arrow key over `optionCount` options.
 * From no highlight, Down goes to the first option and Up to the last; otherwise it moves one step,
 * clamped at both ends without wrapping.
 */
export function highlightAfterArrow(current: number, key: "ArrowDown" | "ArrowUp", optionCount: number): number {
  if (key === "ArrowDown") {
    return current === NO_HIGHLIGHT ? FIRST_OPTION_INDEX : Math.min(current + 1, optionCount - 1);
  }
  return current === NO_HIGHLIGHT ? optionCount - 1 : Math.max(current - 1, FIRST_OPTION_INDEX);
}
