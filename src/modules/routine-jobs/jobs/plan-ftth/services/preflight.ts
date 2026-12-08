import type { DbColumnMetadata } from "@/core/types/db";
import { fetchCatalogColumns, type CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { parseGeometryType } from "../../actualizar-padron/domain/geometryType";
import { GENERIC_GEOMETRY_TYPE } from "../../actualizar-padron/constants";
import { numberOf } from "../../shared/rowMapping";
import { readIdSequence } from "../../shared/tableFacts";
import { idSequenceIssues } from "../../shared/targetIssues";
import { labelOf, tablePrivilegeIssues, tableStructureIssuesOf } from "../../shared/targetPreflight";
import {
  PLAN_FTTH_COLUMN,
  PLAN_FTTH_FINAL_PRIVILEGES,
  PLAN_FTTH_REQUIRED_COLUMNS,
  PLAN_FTTH_SRID,
  PLAN_FTTH_TEXT_LIMITS,
} from "../constants";
import {
  buildCountSql,
  planFtthSequenceName,
  quotedRelationOf,
  SCHEMA_CREATE_PRIVILEGE_SQL,
  SEQUENCE_USE_PRIVILEGE_SQL,
  STATE_SQL,
} from "../domain/tableSql";

export interface PlanFtthTableState {
  schemaExists: boolean;
  tableExists: boolean;
  sequenceExists: boolean;
  catalog: DbColumnMetadata[];
  rows: number;
}

const STRUCTURE_TITLE = "destino";
const POLYGON_TYPE = "POLYGON";
const TEXT_TYPE_PATTERN = /^(character varying|character|text)/i;
const WIDTH_PATTERN = /\((\d+)\)$/;

export async function readTableState(
  session: CatalogQuerySession,
  target: TableLayout,
  year: string
): Promise<PlanFtthTableState> {
  const sequence = planFtthSequenceName(year);
  const flags = await session.query(STATE_SQL, [
    target.schema,
    quotedRelationOf(target.schema, target.table),
    quotedRelationOf(target.schema, sequence),
  ]);
  const row = flags.rows[0] ?? {};
  const tableExists = row.table_exists === true;
  const catalog = tableExists ? await fetchCatalogColumns(session, target.schema, target.table) : [];
  const rows = tableExists ? numberOf((await session.query(buildCountSql(target))).rows[0]?.rows) : 0;
  return {
    schemaExists: row.schema_exists === true,
    tableExists,
    sequenceExists: row.sequence_exists === true,
    catalog,
    rows,
  };
}

async function hasPrivilege(session: CatalogQuerySession, sql: string, object: string): Promise<boolean> {
  const result = await session.query(sql, [object]);
  return result.rows[0]?.has_privilege === true;
}

async function createIssuesOf(
  session: CatalogQuerySession,
  target: TableLayout,
  year: string,
  state: PlanFtthTableState
): Promise<string[]> {
  const label = labelOf(target);
  const sequence = quotedRelationOf(target.schema, planFtthSequenceName(year));
  const issues: string[] = [];
  if (!(await hasPrivilege(session, SCHEMA_CREATE_PRIVILEGE_SQL, target.schema))) {
    issues.push(`No tiene privilegio CREATE sobre el esquema ${target.schema}, necesario para crear la tabla ${label}.`);
  }
  if (state.sequenceExists) {
    issues.push(`Ya existe la secuencia ${sequence} y la tabla ${label} no: elimine la secuencia antes de cargar.`);
  }
  return issues;
}

function geometryIssuesOf(label: string, catalog: readonly DbColumnMetadata[]): string[] {
  const column = PLAN_FTTH_COLUMN.GEOM;
  const dataType = catalog.find((entry) => entry.column_name === column)?.data_type;
  if (dataType === undefined) return [];
  const typing = parseGeometryType(dataType);
  if (typing === undefined) return [`La columna "${column}" de la tabla ${label} no es de tipo geometría.`];
  const typeName = typing.typeName?.toUpperCase() ?? GENERIC_GEOMETRY_TYPE;
  if (typeName !== GENERIC_GEOMETRY_TYPE && typeName !== POLYGON_TYPE) {
    return [`La columna geométrica "${column}" de la tabla ${label} es ${typing.typeName}; debe ser Polygon o Geometry.`];
  }
  if (typing.srid !== PLAN_FTTH_SRID) {
    return [`La columna geométrica "${column}" de la tabla ${label} tiene SRID ${typing.srid}; debe ser ${PLAN_FTTH_SRID}.`];
  }
  return [];
}

function textWidthIssuesOf(label: string, catalog: readonly DbColumnMetadata[]): string[] {
  return Object.entries(PLAN_FTTH_TEXT_LIMITS).flatMap(([column, limit]) => {
    const dataType = catalog.find((entry) => entry.column_name === column)?.data_type;
    if (dataType === undefined) return [];
    if (!TEXT_TYPE_PATTERN.test(dataType.trim())) {
      return [`La columna "${column}" de la tabla ${label} es ${dataType}; debe ser texto de al menos ${limit} caracteres.`];
    }
    const width = WIDTH_PATTERN.exec(dataType.trim())?.[1];
    if (width === undefined || Number(width) >= limit) return [];
    return [`La columna "${column}" de la tabla ${label} tiene ${width} caracteres y el proceso carga hasta ${limit}.`];
  });
}

const CASCADE_FK_SQL = `SELECT c.conname AS name, c.conrelid::regclass::text AS child
FROM pg_catalog.pg_constraint c
WHERE c.contype = 'f' AND c.confdeltype = 'c' AND c.confrelid = to_regclass($1::text)`;

async function cascadeIssuesOf(session: CatalogQuerySession, target: TableLayout): Promise<string[]> {
  const result = await session.query(CASCADE_FK_SQL, [quotedRelationOf(target.schema, target.table)]);
  if (result.rows.length === 0) return [];
  const names = result.rows.map((row) => `${String(row.name)} en ${String(row.child)}`);
  return [
    `La tabla ${labelOf(target)} tiene claves foráneas con borrado en cascada (${names.join(", ")}): el proceso borra filas con DELETE y eso borraría filas de otras tablas.`,
  ];
}

async function idIssuesOf(session: CatalogQuerySession, target: TableLayout, state: PlanFtthTableState): Promise<string[]> {
  const label = labelOf(target);
  const idColumn = PLAN_FTTH_COLUMN.ID;
  if (!state.catalog.some((entry) => entry.column_name === idColumn)) return [];
  const idDefault = state.catalog.find((entry) => entry.column_name === idColumn)?.column_default ?? null;
  const sequence = await readIdSequence(session, target, idColumn, idDefault);
  if (sequence === null) return idSequenceIssues(label, idColumn, sequence);
  if (await hasPrivilege(session, SEQUENCE_USE_PRIVILEGE_SQL, sequence)) return [];
  return [`No tiene privilegio USAGE ni UPDATE sobre la secuencia ${sequence}, necesario para asignar los id de ${label}.`];
}

async function existingIssuesOf(session: CatalogQuerySession, target: TableLayout, state: PlanFtthTableState): Promise<string[]> {
  const label = labelOf(target);
  const columns = state.catalog.map((entry) => entry.column_name);
  const missing = PLAN_FTTH_REQUIRED_COLUMNS.filter((column) => !columns.includes(column));
  return [
    ...(missing.length === 0 ? [] : [`La tabla ${label} no tiene las columnas requeridas: ${missing.join(", ")}.`]),
    ...(await tableStructureIssuesOf(session, target, STRUCTURE_TITLE)),
    ...(await cascadeIssuesOf(session, target)),
    ...geometryIssuesOf(label, state.catalog),
    ...textWidthIssuesOf(label, state.catalog),
    ...(await tablePrivilegeIssues(session, target, PLAN_FTTH_FINAL_PRIVILEGES)),
    ...(await idIssuesOf(session, target, state)),
  ];
}

export async function planFtthPreflightIssues(
  session: CatalogQuerySession,
  target: TableLayout,
  year: string,
  state: PlanFtthTableState
): Promise<string[]> {
  if (!state.schemaExists) return [`No existe el esquema ${target.schema}.`];
  if (!state.tableExists) return createIssuesOf(session, target, year, state);
  return existingIssuesOf(session, target, state);
}
