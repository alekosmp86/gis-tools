import { KML_MAX_CHARACTERS, PLAN_FTTH_TABLE_PREFIX } from "../../jobs/plan-ftth/constants";
import { PLAN_FTTH_MESSAGES } from "./planFtthTexts";

const YEAR_PATTERN = /^\d{4}$/;
const YEAR_IN_NAME_PATTERN = /(?<!\d)(\d{4})(?!\d)/;
const KML_EXTENSION = ".kml";

export const kmlProblemOf = (file: Pick<File, "name" | "size">): string | null => {
  if (!file.name.toLowerCase().endsWith(KML_EXTENSION)) return PLAN_FTTH_MESSAGES.kmlType;
  if (file.size > KML_MAX_CHARACTERS) return PLAN_FTTH_MESSAGES.kmlSize;
  return null;
};

export const yearFromFileName = (fileName: string): string | null => YEAR_IN_NAME_PATTERN.exec(fileName)?.[1] ?? null;

export const isPlanYear = (year: string): boolean => YEAR_PATTERN.test(year.trim());

export const planFtthTableOf = (schema: string, year: string): string =>
  `${schema.trim()}.${PLAN_FTTH_TABLE_PREFIX}${year.trim()}`;
