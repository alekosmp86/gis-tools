import { plural } from "../../shared/text";
import type { LocalidadChoice } from "../types";
import { listedCodesOf } from "./unmappedClassify";

const repeatedCodesOf = (choices: readonly LocalidadChoice[]): string[] => {
  const counts = new Map<string, number>();
  for (const choice of choices) counts.set(choice.code, (counts.get(choice.code) ?? 0) + 1);
  return [...counts].filter(([, count]) => count > 1).map(([code]) => code);
};

/** LG-13: a choice must name a row without shape and without code, once. Nothing is written when one does not. */
export function choiceCodeBlockersOf(choices: readonly LocalidadChoice[], eligibleCodes: ReadonlySet<string>): string[] {
  const blockers: string[] = [];
  const repeated = repeatedCodesOf(choices);
  if (repeated.length > 0) {
    blockers.push(
      `${plural(repeated.length, "localidad aparece", "localidades aparecen")} más de una vez en las elecciones de código: ${listedCodesOf(repeated)}.`
    );
  }
  const notEligible = choices.map((choice) => choice.code).filter((code) => !eligibleCodes.has(code));
  if (notEligible.length > 0) {
    blockers.push(
      `${plural(notEligible.length, "localidad elegida no está", "localidades elegidas no están")} sin geometría y sin código: ${listedCodesOf(notEligible)}. Quite la elección.`
    );
  }
  return blockers;
}

/** LG-11: a manual or shapefile choice never replaces an official shape. */
export function choiceOfficialBlockersOf(choices: readonly LocalidadChoice[], officialCodes: ReadonlySet<string>): string[] {
  const withOfficial = choices.map((choice) => choice.code).filter((code) => officialCodes.has(code));
  if (withOfficial.length === 0) return [];
  return [
    `${plural(withOfficial.length, "localidad elegida tiene", "localidades elegidas tienen")} geometría oficial: ${listedCodesOf(withOfficial)}. Una elección no puede reemplazar una geometría oficial. Quite la elección.`,
  ];
}

/** LM-29: a chosen candidate that no longer exists in its source, or whose SRID cannot be transformed. */
export function choiceEntryBlockersOf(missingCodes: readonly string[], unsupportedCodes: readonly string[]): string[] {
  const blockers: string[] = [];
  if (missingCodes.length > 0) {
    blockers.push(
      `${plural(missingCodes.length, "elección no existe", "elecciones no existen")} en su fuente: ${listedCodesOf(missingCodes)}. Elija de nuevo.`
    );
  }
  if (unsupportedCodes.length > 0) {
    blockers.push(
      `La geometría elegida para ${listedCodesOf(unsupportedCodes)} tiene SRID 0 o desconocido: no se puede transformar al SRID de destino.`
    );
  }
  return blockers;
}
