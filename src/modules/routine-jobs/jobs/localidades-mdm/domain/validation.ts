import { SAMPLE_LIMIT } from "../../shared/limits";
import { plural } from "../../shared/text";
import {
  LOCALIDAD_CODE_LENGTH,
  LOCALIDAD_COLUMN,
  LOCALIDAD_DATA_COLUMNS,
  LOCALIDAD_ISO_CODE_LENGTH,
  LOCALIDAD_SYSTEMS,
  type LocalidadDataColumn,
} from "../constants";
import { characterCountOf, isLocalidadSystem, isoCodeOf } from "./normalize";
import type { CatalogEntry, ColumnLimits, LocalidadRecord, MappingEntry } from "../types";

const LIST_SEPARATOR = ", ";
const PAIR_SEPARATOR = "|";

const listedOf = (items: readonly string[]): string => {
  const shown = items.slice(0, SAMPLE_LIMIT).join(LIST_SEPARATOR);
  return items.length > SAMPLE_LIMIT ? `${shown} y ${items.length - SAMPLE_LIMIT} más` : shown;
};

const duplicatesOf = (values: readonly string[]): string[] => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].filter(([, count]) => count > 1).map(([value]) => value);
};

const hasValidCodeLength = (code: string | null): code is string =>
  code !== null && characterCountOf(code) === LOCALIDAD_CODE_LENGTH;

const invalidCodeLines = (catalog: readonly CatalogEntry[]): string[] =>
  catalog
    .filter((entry) => !hasValidCodeLength(entry.code))
    .map((entry) => `${entry.code ?? "(vacío)"} (fila ${entry.line})`);

export function catalogBlockersOf(catalog: readonly CatalogEntry[]): string[] {
  if (catalog.length === 0) return ["El catálogo no tiene filas: no hay localidades para cargar."];
  const blockers: string[] = [];
  const invalidCodes = invalidCodeLines(catalog);
  if (invalidCodes.length > 0) {
    blockers.push(
      `${plural(invalidCodes.length, "código no tiene", "códigos no tienen")} ${LOCALIDAD_CODE_LENGTH} caracteres: ${listedOf(invalidCodes)}.`
    );
  }
  const namelessCodes = catalog.flatMap((entry) => (entry.code !== null && entry.name === null ? [entry.code] : []));
  if (namelessCodes.length > 0) {
    blockers.push(`${plural(namelessCodes.length, "código no tiene", "códigos no tienen")} nombre: ${listedOf(namelessCodes)}.`);
  }
  const codes = catalog.flatMap((entry) => (entry.code === null ? [] : [entry.code]));
  const repeated = duplicatesOf(codes);
  if (repeated.length > 0) {
    blockers.push(`${plural(repeated.length, "código aparece", "códigos aparecen")} repetido en el catálogo: ${listedOf(repeated)}.`);
  }
  return blockers;
}

const unknownSystemText = (mapping: MappingEntry): string =>
  `fila ${mapping.line} (sistema "${mapping.system ?? "vacío"}")`;

const emptyMappingCodeText = (mapping: MappingEntry): string => `fila ${mapping.line}`;

export function mappingBlockersOf(mapping: readonly MappingEntry[], catalogCodes: ReadonlySet<string>): string[] {
  const blockers: string[] = [];
  const emptyCodes = mapping.filter((entry) => entry.code === null);
  if (emptyCodes.length > 0) {
    blockers.push(`La asignación tiene ${plural(emptyCodes.length, "fila sin código", "filas sin código")}: ${listedOf(emptyCodes.map(emptyMappingCodeText))}.`);
  }
  const unknownSystems = mapping.filter((entry) => !isLocalidadSystem(entry.system));
  if (unknownSystems.length > 0) {
    blockers.push(
      `La asignación tiene ${plural(unknownSystems.length, "sistema desconocido", "sistemas desconocidos")}: ${listedOf(unknownSystems.map(unknownSystemText))}. Los sistemas válidos son ${LOCALIDAD_SYSTEMS.join(", ")}.`
    );
  }
  const pairs = mapping
    .filter((entry) => entry.code !== null && isLocalidadSystem(entry.system))
    .map((entry) => `${entry.code}${PAIR_SEPARATOR}${entry.system}`);
  const repeatedPairs = duplicatesOf(pairs).map((pair) => pair.split(PAIR_SEPARATOR).join(" / "));
  if (repeatedPairs.length > 0) {
    blockers.push(`La asignación repite ${plural(repeatedPairs.length, "par código-sistema", "pares código-sistema")}: ${listedOf(repeatedPairs)}.`);
  }
  const orphanCodes = [...new Set(mapping.flatMap((entry) => (entry.code === null || catalogCodes.has(entry.code) ? [] : [entry.code])))];
  if (orphanCodes.length > 0) {
    blockers.push(
      `${plural(orphanCodes.length, "código de la asignación no está", "códigos de la asignación no están")} en el catálogo: ${listedOf(orphanCodes)}.`
    );
  }
  return blockers;
}

function codesWithoutMappingOf(catalog: readonly CatalogEntry[], mapping: readonly MappingEntry[]): string[] {
  const mappedCodes = new Set(mapping.map((entry) => entry.code));
  return catalog.flatMap((entry) => (entry.code !== null && !mappedCodes.has(entry.code) ? [entry.code] : []));
}

function isoCodeMismatchesOf(catalog: readonly CatalogEntry[]): string[] {
  return catalog.flatMap((entry) => {
    if (!hasValidCodeLength(entry.code) || entry.isoCode === null) return [];
    return entry.isoCode === isoCodeOf(entry.code) ? [] : [`${entry.code} (isoCode ${entry.isoCode})`];
  });
}

export function fileWarningsOf(catalog: readonly CatalogEntry[], mapping: readonly MappingEntry[]): string[] {
  const warnings: string[] = [];
  const withoutMapping = codesWithoutMappingOf(catalog, mapping);
  if (withoutMapping.length > 0) {
    warnings.push(
      `${plural(withoutMapping.length, "código del catálogo no tiene", "códigos del catálogo no tienen")} asignación en ningún sistema: ${listedOf(withoutMapping)}.`
    );
  }
  const mismatches = isoCodeMismatchesOf(catalog);
  if (mismatches.length > 0) {
    warnings.push(
      `${plural(mismatches.length, "isoCode no coincide", "isoCode no coinciden")} con las ${LOCALIDAD_ISO_CODE_LENGTH} primeras letras del código: ${listedOf(mismatches)}. Se usan las primeras letras del código.`
    );
  }
  return warnings;
}

const overLimitCodes = (records: readonly LocalidadRecord[], column: LocalidadDataColumn, limit: number): string[] =>
  records.flatMap((record) => {
    const value = record[column];
    return value !== null && characterCountOf(value) > limit ? [record[LOCALIDAD_COLUMN.CODE] ?? ""] : [];
  });

export function lengthBlockersOf(records: readonly LocalidadRecord[], limits: ColumnLimits): string[] {
  return LOCALIDAD_DATA_COLUMNS.flatMap((column) => {
    const limit = limits[column];
    if (limit === undefined) return [];
    const codes = overLimitCodes(records, column, limit);
    if (codes.length === 0) return [];
    return [
      `${plural(codes.length, "código tiene", "códigos tienen")} un valor de "${column}" más largo que la columna (máximo ${limit}): ${listedOf(codes)}.`,
    ];
  });
}

export function headerIssuesOf(fileLabel: string, presentHeaders: readonly string[], expectedHeaders: readonly string[]): string[] {
  const present = new Set(presentHeaders.map((header) => header.trim().toLowerCase()));
  const missing = expectedHeaders.filter((header) => !present.has(header.toLowerCase()));
  if (missing.length === 0) return [];
  const names = missing.map((header) => `"${header}"`).join(", ");
  const noun = missing.length === 1 ? "la columna" : "las columnas";
  return [`El archivo ${fileLabel} no tiene ${noun} ${names}.`];
}
