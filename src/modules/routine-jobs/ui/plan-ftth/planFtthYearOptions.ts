import type { SelectFieldOption } from "@/ui-kit/types/ui";
import { isPlanYear } from "./planFtthFile";
import { PLAN_FTTH_YEAR_PLACEHOLDER } from "./planFtthTexts";

const YEARS_BEFORE = 2;
const YEARS_AFTER = 3;

export function planFtthYearOptionsOf(
  currentYear: number,
  selectedYear: string,
  detectedYear: string | null
): SelectFieldOption<string>[] {
  const years = new Set<string>();
  for (let year = currentYear - YEARS_BEFORE; year <= currentYear + YEARS_AFTER; year++) years.add(String(year));
  if (detectedYear !== null && isPlanYear(detectedYear)) years.add(detectedYear);
  if (isPlanYear(selectedYear)) years.add(selectedYear);
  const options = [...years].sort().map((year) => ({ value: year, label: year }));
  return isPlanYear(selectedYear) ? options : [{ value: "", label: PLAN_FTTH_YEAR_PLACEHOLDER }, ...options];
}
