import { buildAnalyzeStatement } from "@/core/services/sqlStatements";
import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { q } from "../../shared/sqlFragments";
import {
  LOCALIDAD_COLUMN,
  LOCALIDAD_COMPARED_COLUMNS,
  LOCALIDAD_DATA_COLUMNS,
} from "../constants";

const DATES = [LOCALIDAD_COLUMN.DATE_ALTA, LOCALIDAD_COLUMN.DATE_UPDATE] as const;

export const buildLockFinalSql = (final: TableLayout): string =>
  `LOCK TABLE ${qualifiedName(final)} IN SHARE ROW EXCLUSIVE MODE`;

export const buildCurrentRowsSql = (final: TableLayout): string => {
  const columns = LOCALIDAD_DATA_COLUMNS.map((column) => `${physicalColumn(final, column)} AS ${q(column)}`).join(", ");
  return `SELECT ${columns} FROM ${qualifiedName(final)}`;
};

export const buildStagingCountSql = (staging: TableLayout): string =>
  `SELECT count(*) AS "rows" FROM ${qualifiedName(staging)}`;

export const buildDeleteStagingSql = (staging: TableLayout): string =>
  `WITH "deleted" AS (DELETE FROM ${qualifiedName(staging)} RETURNING 1) SELECT count(*) AS "deleted" FROM "deleted"`;

export function buildInsertStagingSql(staging: TableLayout): string {
  const targets = LOCALIDAD_DATA_COLUMNS.map((column) => physicalColumn(staging, column)).join(", ");
  const sources = LOCALIDAD_DATA_COLUMNS.map((column) => `r.${q(column)}`).join(", ");
  const shape = LOCALIDAD_DATA_COLUMNS.map((column) => `${q(column)} text`).join(", ");
  return [
    `WITH "inserted" AS (INSERT INTO ${qualifiedName(staging)} (${targets})`,
    `SELECT ${sources} FROM jsonb_to_recordset($1::jsonb) AS r(${shape}) RETURNING 1)`,
    `SELECT count(*) AS "inserted" FROM "inserted"`,
  ].join(" ");
}

export function buildInsertNewFinalSql(staging: TableLayout, final: TableLayout): string {
  const targets = [...LOCALIDAD_DATA_COLUMNS, ...DATES].map((column) => physicalColumn(final, column)).join(", ");
  const sources = [
    ...LOCALIDAD_DATA_COLUMNS.map((column) => `s.${physicalColumn(staging, column)}`),
    "CURRENT_DATE",
    "CURRENT_DATE",
  ].join(", ");
  const finalCode = physicalColumn(final, LOCALIDAD_COLUMN.CODE);
  const stagingCode = physicalColumn(staging, LOCALIDAD_COLUMN.CODE);
  return [
    `WITH "inserted" AS (INSERT INTO ${qualifiedName(final)} (${targets})`,
    `SELECT ${sources} FROM ${qualifiedName(staging)} AS s`,
    `WHERE NOT EXISTS (SELECT 1 FROM ${qualifiedName(final)} AS f WHERE f.${finalCode} = s.${stagingCode}) RETURNING 1)`,
    `SELECT count(*) AS "inserted" FROM "inserted"`,
  ].join(" ");
}

export function buildUpdateChangedFinalSql(staging: TableLayout, final: TableLayout): string {
  const assignments = [
    ...LOCALIDAD_COMPARED_COLUMNS.map((column) => `${physicalColumn(final, column)} = s.${physicalColumn(staging, column)}`),
    `${physicalColumn(final, LOCALIDAD_COLUMN.DATE_UPDATE)} = CURRENT_DATE`,
  ].join(", ");
  const differences = LOCALIDAD_COMPARED_COLUMNS.map(
    (column) => `f.${physicalColumn(final, column)} IS DISTINCT FROM s.${physicalColumn(staging, column)}`
  ).join(" OR ");
  const finalCode = physicalColumn(final, LOCALIDAD_COLUMN.CODE);
  const stagingCode = physicalColumn(staging, LOCALIDAD_COLUMN.CODE);
  return [
    `WITH "updated" AS (UPDATE ${qualifiedName(final)} AS f SET ${assignments}`,
    `FROM ${qualifiedName(staging)} AS s`,
    `WHERE f.${finalCode} = s.${stagingCode} AND (${differences}) RETURNING 1)`,
    `SELECT count(*) AS "updated" FROM "updated"`,
  ].join(" ");
}

export const buildAnalyzeTableSql = (layout: TableLayout): string => buildAnalyzeStatement(layout.schema, layout.table);
