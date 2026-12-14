import {
  CATALOG_HEADERS,
  CATALOG_TABLE_ROLES,
  MAPPING_HEADERS,
  LOCALIDADES_CONFIRM_REQUIRED_MESSAGE,
  LOCALIDADES_MDM_STAGE,
  LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE,
  UNMAPPED_TABLE_ROLES,
  type LocalidadesMdmStage,
  type LocalidadesMdmTableRole,
} from "../jobs/localidades-mdm/constants";
import type { DbConfig } from "@/core/types/db";
import { assertDistinctLocalidadesTables } from "../jobs/localidades-mdm/domain/tableRoles";
import type {
  CatalogTables,
  LocalidadesMdmCatalogParams,
  LocalidadesMdmParams,
  LocalidadesMdmTableRef,
  LocalidadesMdmUnmappedParams,
  RawCell,
  RawRow,
  SourceFile,
  UnmappedTables,
} from "../jobs/localidades-mdm/types";
import {
  assertTablesDistinct,
  invalid,
  isRecord,
  parseConnection,
  readBoolean,
  readRecord,
  readRequiredText,
  toDbConfig,
  type JsonRecord,
} from "./requestParsing";

const SOURCE_FILE_NAME_FIELD = "fileName";
const SOURCE_ROWS_FIELD = "rows";

function readTableRef(tables: JsonRecord, role: LocalidadesMdmTableRole): LocalidadesMdmTableRef {
  const entry = readRecord(tables, role);
  return { schema: readRequiredText(entry, "schema"), table: readRequiredText(entry, "table") };
}

function readTableRefs<Role extends LocalidadesMdmTableRole>(
  body: JsonRecord,
  roles: readonly Role[]
): Record<Role, LocalidadesMdmTableRef> {
  const tables = readRecord(body, "tables");
  return Object.fromEntries(roles.map((role) => [role, readTableRef(tables, role)])) as Record<Role, LocalidadesMdmTableRef>;
}

function readCell(value: unknown, fileLabel: string): RawCell {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return String(value);
  throw invalid(`El archivo ${fileLabel} tiene celdas con un tipo no válido.`);
}

function readRow(value: unknown, fileLabel: string): RawRow {
  if (!isRecord(value)) throw invalid(`Cada fila del archivo ${fileLabel} debe ser un objeto.`);
  return Object.fromEntries(Object.entries(value).map(([key, cell]) => [key, readCell(cell, fileLabel)]));
}

function readRows(record: JsonRecord, fileLabel: string): RawRow[] {
  const rows = record[SOURCE_ROWS_FIELD];
  if (!Array.isArray(rows)) throw invalid(`El campo rows del archivo ${fileLabel} debe ser una lista.`);
  return rows.map((row: unknown) => readRow(row, fileLabel));
}

function assertHeadersPresent(rows: RawRow[], headers: readonly string[], fileLabel: string): void {
  if (rows.length === 0) return;
  const missing = headers.filter((header) => !rows.every((row) => header in row));
  if (missing.length > 0) {
    throw invalid(`El archivo ${fileLabel} no tiene la columna ${missing.map((header) => `"${header}"`).join(", ")} en todas sus filas.`);
  }
}

function readSourceFile(body: JsonRecord, key: string, fileLabel: string, headers: readonly string[]): SourceFile {
  const record = readRecord(body, key);
  const rows = readRows(record, fileLabel);
  assertHeadersPresent(rows, headers, fileLabel);
  return {
    fileName: readRequiredText(record, SOURCE_FILE_NAME_FIELD),
    rows,
  };
}

function readStage(body: JsonRecord): LocalidadesMdmStage {
  const stage = readRequiredText(body, "stage");
  if (stage === LOCALIDADES_MDM_STAGE.CATALOG) return LOCALIDADES_MDM_STAGE.CATALOG;
  if (stage === LOCALIDADES_MDM_STAGE.UNMAPPED) return LOCALIDADES_MDM_STAGE.UNMAPPED;
  throw invalid(`El campo stage debe ser ${LOCALIDADES_MDM_STAGE.CATALOG} o ${LOCALIDADES_MDM_STAGE.UNMAPPED}.`);
}

const CONFIRM_MESSAGE_BY_STAGE: Record<LocalidadesMdmStage, string> = {
  [LOCALIDADES_MDM_STAGE.CATALOG]: LOCALIDADES_CONFIRM_REQUIRED_MESSAGE,
  [LOCALIDADES_MDM_STAGE.UNMAPPED]: LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE,
};

interface StartBase {
  config: DbConfig;
  dryRun: boolean;
  confirm: boolean;
}

function parseCatalogParams(body: JsonRecord, base: StartBase): LocalidadesMdmCatalogParams {
  const params: LocalidadesMdmCatalogParams = {
    ...base,
    stage: LOCALIDADES_MDM_STAGE.CATALOG,
    tables: readTableRefs(body, CATALOG_TABLE_ROLES) as CatalogTables,
    catalog: readSourceFile(body, "catalog", "de catálogo", CATALOG_HEADERS),
    mapping: readSourceFile(body, "mapping", "de asignación", MAPPING_HEADERS),
  };
  assertTablesDistinct(params, assertDistinctLocalidadesTables);
  return params;
}

function parseUnmappedParams(body: JsonRecord, base: StartBase): LocalidadesMdmUnmappedParams {
  const params: LocalidadesMdmUnmappedParams = {
    ...base,
    stage: LOCALIDADES_MDM_STAGE.UNMAPPED,
    tables: readTableRefs(body, UNMAPPED_TABLE_ROLES) as UnmappedTables,
  };
  assertTablesDistinct(params, assertDistinctLocalidadesTables);
  return params;
}

export function parseLocalidadesMdmStartRequest(body: JsonRecord): LocalidadesMdmParams {
  const stage = readStage(body);
  const base = {
    config: toDbConfig(parseConnection(body)),
    dryRun: readBoolean(body, "dryRun"),
    confirm: readBoolean(body, "confirm"),
  };
  if (!base.dryRun && !base.confirm) throw invalid(CONFIRM_MESSAGE_BY_STAGE[stage]);
  return stage === LOCALIDADES_MDM_STAGE.CATALOG
    ? parseCatalogParams(body, base)
    : parseUnmappedParams(body, base);
}
