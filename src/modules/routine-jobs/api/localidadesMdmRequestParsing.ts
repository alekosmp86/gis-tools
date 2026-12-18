import {
  CANDIDATE_SOURCE,
  CATALOG_HEADERS,
  CATALOG_TABLE_ROLES,
  MAPPING_HEADERS,
  LOCALIDADES_CONFIRM_REQUIRED_MESSAGE,
  LOCALIDADES_MDM_STAGE,
  LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE,
  RETIRED_UNMAPPED_TABLE_ROLES,
  UNMAPPED_TABLE_ROLES,
  type CandidateSource,
  type LocalidadesMdmStage,
  type LocalidadesMdmTableRole,
  type UnmappedTableRole,
} from "../jobs/localidades-mdm/constants";
import type { ShapeFeatureRef, ShapeGeometry } from "../jobs/localidades-mdm/domain/shapeMatch";
import type { DbConfig } from "@/core/types/db";
import { assertDistinctLocalidadesTables } from "../jobs/localidades-mdm/domain/tableRoles";
import type {
  CatalogTables,
  LocalidadChoice,
  LocalidadesCandidateGeometryParams,
  LocalidadesCandidatesParams,
  LocalidadesMdmCatalogParams,
  LocalidadesMdmParams,
  LocalidadesMdmTableRef,
  LocalidadesMdmUnmappedParams,
  RawCell,
  RawRow,
  ShapeUpload,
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

/** LG-17: the stage Geometrías reads its tables by the new roles only; a retired role is refused. */
function readUnmappedTables(body: JsonRecord): Record<UnmappedTableRole, LocalidadesMdmTableRef> {
  const tables = readRecord(body, "tables");
  const retired = RETIRED_UNMAPPED_TABLE_ROLES.filter((role) => role in tables);
  if (retired.length > 0) {
    throw invalid(`Los roles ${retired.join(", ")} ya no existen en la etapa Geometrías: quítelos de la petición.`);
  }
  return readTableRefs(body, UNMAPPED_TABLE_ROLES);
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

const CANDIDATE_SOURCES: readonly string[] = Object.values(CANDIDATE_SOURCE);

function readCandidateSource(value: unknown): CandidateSource {
  if (typeof value !== "string" || !CANDIDATE_SOURCES.includes(value)) {
    throw invalid(`El campo source debe ser ${CANDIDATE_SOURCES.join(" o ")}.`);
  }
  return value as CandidateSource;
}

function readCandidateId(value: unknown): string {
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  if (typeof value === "string" && value.trim() !== "") return value.trim();
  throw invalid("El campo id es obligatorio.");
}

function readChoice(entry: unknown): LocalidadChoice {
  if (!isRecord(entry)) throw invalid("Cada elección debe ser un objeto con code, source e id.");
  return {
    code: readRequiredText(entry, "code").trim(),
    source: readCandidateSource(entry.source),
    id: readCandidateId(entry.id),
  };
}

function readChoices(body: JsonRecord): LocalidadChoice[] {
  if (body.choices === undefined || body.choices === null) return [];
  if (!Array.isArray(body.choices)) throw invalid("El campo choices debe ser una lista.");
  return body.choices.map(readChoice);
}

const MAX_SHAPE_FEATURES = 5000;
const MAX_SHAPE_REQUEST_CHARS = 8_000_000;

function readOptionalText(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw invalid(`El campo ${field} de cada forma debe ser texto.`);
  return value;
}

function readShapeGeometry(value: unknown): ShapeGeometry {
  if (!isRecord(value) || typeof value.type !== "string" || !Array.isArray(value.coordinates)) {
    throw invalid("Cada forma del archivo debe ser un polígono GeoJSON.");
  }
  return { type: value.type, coordinates: value.coordinates };
}

function readShapeFeature(value: unknown): ShapeFeatureRef {
  if (!isRecord(value) || !Number.isInteger(value.line)) throw invalid("Cada forma del archivo necesita su número de línea.");
  return {
    line: value.line as number,
    code: readOptionalText(value.code, "code"),
    prefix: readOptionalText(value.prefix, "prefix"),
    name: readOptionalText(value.name, "name"),
    geometry: readShapeGeometry(value.geometry),
  };
}

function readAcceptedLines(value: unknown): number[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((line) => Number.isInteger(line))) {
    throw invalid("El campo accepted del archivo de forma debe ser una lista de números de línea.");
  }
  return value as number[];
}

/** LG-19: the optional shapefile of stage Geometrías; absent means no shapefile. */
function readShapeUpload(value: unknown): ShapeUpload | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) throw invalid("El campo shapes debe ser un objeto.");
  if (JSON.stringify(value).length > MAX_SHAPE_REQUEST_CHARS) {
    throw invalid("El archivo de forma es demasiado grande para cargarlo con la carga (máximo 8 MB de datos). Divídalo en partes.");
  }
  if (!Array.isArray(value.features)) throw invalid("El campo features del archivo de forma debe ser una lista.");
  if (value.features.length > MAX_SHAPE_FEATURES) {
    throw invalid(`El archivo de forma tiene más de ${MAX_SHAPE_FEATURES} registros: divídalo en partes.`);
  }
  if (!Number.isSafeInteger(value.srid) || (value.srid as number) <= 0) {
    throw invalid("El SRID del archivo de forma no es válido: revise el .prj.");
  }
  return {
    fileName: readRequiredText(value, "fileName"),
    srid: value.srid as number,
    label: typeof value.label === "string" ? value.label.trim() : "",
    codeAttribute: value.codeAttribute === true,
    prefixAttribute: value.prefixAttribute === true,
    features: value.features.map(readShapeFeature),
    accepted: readAcceptedLines(value.accepted),
  };
}

function parseUnmappedParams(body: JsonRecord, base: StartBase): LocalidadesMdmUnmappedParams {
  const params: LocalidadesMdmUnmappedParams = {
    ...base,
    stage: LOCALIDADES_MDM_STAGE.UNMAPPED,
    tables: readUnmappedTables(body) as UnmappedTables,
    choices: readChoices(body),
    shapes: readShapeUpload(body.shapes),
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

/** The candidate list: the connection and every table of the unmapped stage, which the picker resolves. */
export function parseLocalidadesMdmCandidatesRequest(body: JsonRecord): LocalidadesCandidatesParams {
  return { config: toDbConfig(parseConnection(body)), tables: readUnmappedTables(body) as UnmappedTables };
}

/** One candidate's outline: the candidate list request plus the source and id of the entry. */
export function parseLocalidadesMdmCandidateGeometryRequest(body: JsonRecord): LocalidadesCandidateGeometryParams {
  return {
    ...parseLocalidadesMdmCandidatesRequest(body),
    source: readCandidateSource(body.source),
    id: readCandidateId(body.id),
  };
}
