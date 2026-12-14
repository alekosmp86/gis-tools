import {
  CATALOG_HEADER,
  LOCALIDAD_COLUMN,
  LOCALIDAD_ISO_CODE_LENGTH,
  LOCALIDAD_SYSTEMS,
  MAPPING_HEADER,
  SYSTEM_COLUMNS,
  type LocalidadSystem,
} from "../constants";
import type { CatalogEntry, LocalidadRecord, MappingEntry, RawCell, RawRow } from "../types";

const ACCENTED_VOWELS: Readonly<Record<string, string>> = { Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U" };
const ACCENTED_VOWEL_PATTERN = /[ÁÉÍÓÚ]/g;
const INTEGER_TEXT_PATTERN = /^(\d+)\.0+$/;

const ASCII_WHITESPACE_EDGES = /^[ \t\r\n]+|[ \t\r\n]+$/g;

const trimmedOrNull = (value: RawCell | undefined): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(ASCII_WHITESPACE_EDGES, "");
  return text === "" ? null : text;
};

const systemCodeOf = (value: RawCell | undefined): string | null => {
  const text = trimmedOrNull(value);
  return text === null ? null : text.replace(INTEGER_TEXT_PATTERN, "$1");
};

const nameAliasOf = (name: string | null): string | null =>
  name === null
    ? null
    : name.toUpperCase().replace(ACCENTED_VOWEL_PATTERN, (vowel) => ACCENTED_VOWELS[vowel] ?? vowel);

export const characterCountOf = (text: string): number => Array.from(text).length;

export const isoCodeOf = (code: string): string => Array.from(code).slice(0, LOCALIDAD_ISO_CODE_LENGTH).join("");

export const isLocalidadSystem = (value: string | null): value is LocalidadSystem =>
  value !== null && LOCALIDAD_SYSTEMS.some((system) => system === value);

const upperOrNull = (value: RawCell | undefined): string | null => trimmedOrNull(value)?.toUpperCase() ?? null;

const normalizeCatalogRow = (row: RawRow, index: number): CatalogEntry => ({
  line: index + 2,
  code: trimmedOrNull(row[CATALOG_HEADER.CODE]),
  name: trimmedOrNull(row[CATALOG_HEADER.NAME]),
  isoCode: trimmedOrNull(row[CATALOG_HEADER.ISO_CODE]),
});

const normalizeMappingRow = (row: RawRow, index: number): MappingEntry => ({
  line: index + 2,
  code: trimmedOrNull(row[MAPPING_HEADER.CODE]),
  system: upperOrNull(row[MAPPING_HEADER.SYSTEM]),
  systemCode: systemCodeOf(row[MAPPING_HEADER.SYSTEM_CODE]),
});

export const normalizeCatalogRows = (rows: readonly RawRow[]): CatalogEntry[] => rows.map(normalizeCatalogRow);

export const normalizeMappingRows = (rows: readonly RawRow[]): MappingEntry[] => rows.map(normalizeMappingRow);

const withCode = (entry: CatalogEntry): entry is CatalogEntry & { code: string } => entry.code !== null;

const emptyRecordOf = (code: string, name: string | null): LocalidadRecord => ({
  [LOCALIDAD_COLUMN.CODE]: code,
  [LOCALIDAD_COLUMN.NAME]: name,
  [LOCALIDAD_COLUMN.ISO_CODE]: isoCodeOf(code),
  [LOCALIDAD_COLUMN.NAME_ALIAS]: nameAliasOf(name),
  [LOCALIDAD_COLUMN.SYSTEM_ACM]: null,
  [LOCALIDAD_COLUMN.SYSTEM_CODE_ACM]: null,
  [LOCALIDAD_COLUMN.SYSTEM_TLK]: null,
  [LOCALIDAD_COLUMN.SYSTEM_CODE_TLK]: null,
  [LOCALIDAD_COLUMN.SYSTEM_TINCO]: null,
  [LOCALIDAD_COLUMN.SYSTEM_CODE_TINCO]: null,
});

const applySystemMapping = (record: LocalidadRecord, mapping: MappingEntry): void => {
  if (!isLocalidadSystem(mapping.system)) return;
  const columns = SYSTEM_COLUMNS[mapping.system];
  record[columns.name] = mapping.system;
  record[columns.code] = mapping.systemCode;
};

const mappingsByCode = (mapping: readonly MappingEntry[]): Map<string, MappingEntry[]> => {
  const grouped = new Map<string, MappingEntry[]>();
  for (const entry of mapping) {
    if (entry.code === null) continue;
    grouped.set(entry.code, [...(grouped.get(entry.code) ?? []), entry]);
  }
  return grouped;
};

/** One record per catalog code, with its system codes pivoted into the system columns. */
export function buildLocalidadRecords(catalog: readonly CatalogEntry[], mapping: readonly MappingEntry[]): LocalidadRecord[] {
  const grouped = mappingsByCode(mapping);
  return catalog.filter(withCode).map((entry) => {
    const record = emptyRecordOf(entry.code, entry.name);
    for (const systemMapping of grouped.get(entry.code) ?? []) applySystemMapping(record, systemMapping);
    return record;
  });
}
