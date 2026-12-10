import { buildQualifiedTableLabel, quoteIdentifier } from "@/core/services/sqlStatements";
import { qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal, q } from "../../shared/sqlFragments";
import {
  PLAN_FTTH_COLUMN,
  PLAN_FTTH_LOADED_COLUMNS,
  PLAN_FTTH_SEQUENCE_SUFFIX,
  PLAN_FTTH_SOURCE_SRID,
  PLAN_FTTH_SRID,
  PLAN_FTTH_TABLE_PREFIX,
  PLAN_FTTH_TEXT_COLUMNS,
  PLAN_FTTH_TEXT_LIMITS,
} from "../constants";

const PAYLOAD_FROM = "FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS p(value, ord)";

export const planFtthTableName = (year: string): string => `${PLAN_FTTH_TABLE_PREFIX}${year}`;

export const planFtthSequenceName = (year: string): string => `${planFtthTableName(year)}${PLAN_FTTH_SEQUENCE_SUFFIX}`;

export const planFtthTableLayout = (schema: string, year: string): TableLayout => ({
  schema,
  table: planFtthTableName(year),
  columns: {},
});

export const quotedRelationOf = (schema: string, name: string): string => `${quoteIdentifier(schema)}.${quoteIdentifier(name)}`;

const geometryOf = (alias: string): string =>
  `ST_SetSRID(ST_GeomFromGeoJSON((${alias}.value->'geom')::text), ${PLAN_FTTH_SOURCE_SRID})`;

export const STATE_SQL = `SELECT
  EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = $1::text) AS schema_exists,
  to_regclass($2::text) IS NOT NULL AS table_exists,
  to_regclass($3::text) IS NOT NULL AS sequence_exists`;

export const SCHEMA_CREATE_PRIVILEGE_SQL = "SELECT has_schema_privilege(current_user, $1::text, 'CREATE') AS has_privilege";

export const SEQUENCE_USE_PRIVILEGE_SQL = "SELECT has_sequence_privilege(current_user, $1::text, 'USAGE,UPDATE') AS has_privilege";

export const buildCountSql = (target: TableLayout): string => `SELECT count(*) AS "rows" FROM ${qualifiedName(target)}`;

export const buildLockSql = (target: TableLayout): string =>
  `LOCK TABLE ${qualifiedName(target)} IN SHARE ROW EXCLUSIVE MODE`;

export const buildDeleteSql = (target: TableLayout): string => `DELETE FROM ${qualifiedName(target)}`;

export function buildCreateTableSql(target: TableLayout, year: string): string[] {
  const table = qualifiedName(target);
  const sequence = quotedRelationOf(target.schema, planFtthSequenceName(year));
  const definitions: Array<[string, string]> = [
    [PLAN_FTTH_COLUMN.ID, `integer PRIMARY KEY DEFAULT nextval(${literal(sequence)})`],
    ...Object.entries(PLAN_FTTH_TEXT_LIMITS).map(([column, limit]): [string, string] => [column, `varchar(${limit})`]),
    [PLAN_FTTH_COLUMN.GEOM, `geometry(Geometry,${PLAN_FTTH_SRID})`],
    [PLAN_FTTH_COLUMN.FECHA_ACTUALIZACION, "date DEFAULT now()"],
  ];
  return [
    `CREATE SEQUENCE ${sequence}`,
    `CREATE TABLE ${table} (${definitions.map(([column, type]) => `${q(column)} ${type}`).join(", ")})`,
    `ALTER SEQUENCE ${sequence} OWNED BY ${table}.${q(PLAN_FTTH_COLUMN.ID)}`,
    `CREATE INDEX ${q(`${planFtthTableName(year)}_geom_idx`)} ON ${table} USING gist (${q(PLAN_FTTH_COLUMN.GEOM)})`,
  ];
}

export function buildInsertSql(target: TableLayout): string {
  const targets = PLAN_FTTH_LOADED_COLUMNS.map(q).join(", ");
  const sources = [
    ...PLAN_FTTH_TEXT_COLUMNS.map((column) => `p.value->>${literal(column)}`),
    `ST_Transform(${geometryOf("p")}, ${PLAN_FTTH_SRID})`,
  ].join(", ");
  return [
    `WITH "inserted" AS (INSERT INTO ${qualifiedName(target)} (${targets})`,
    `SELECT ${sources} ${PAYLOAD_FROM} RETURNING 1)`,
    `SELECT count(*) AS "inserted" FROM "inserted"`,
  ].join(" ");
}

export function buildExportSql(target: TableLayout): string {
  return [
    `SELECT ${q(PLAN_FTTH_COLUMN.CONCA)}, ${q(PLAN_FTTH_COLUMN.FUENTE_GEOM)},`,
    `ST_AsKML(ST_Transform(${q(PLAN_FTTH_COLUMN.GEOM)}, ${PLAN_FTTH_SOURCE_SRID})) AS "kml"`,
    `FROM ${qualifiedName(target)}`,
    `WHERE ${q(PLAN_FTTH_COLUMN.PLAN)} = $1::text AND ${q(PLAN_FTTH_COLUMN.CONCA)} IS NOT NULL`,
    `ORDER BY ${q(PLAN_FTTH_COLUMN.ID)}`,
  ].join(" ");
}

export function buildInvalidGeometrySql(): string {
  return [
    `SELECT checked."conca" AS "conca", checked."reason" AS "reason"`,
    `FROM (SELECT p.value->>'conca' AS "conca", p.ord AS "ord", ST_IsValidReason(g.geom) AS "reason", ST_IsValid(g.geom) AS "valid"`,
    `${PAYLOAD_FROM} CROSS JOIN LATERAL (SELECT ${geometryOf("p")} AS geom) AS g) AS checked`,
    `WHERE NOT checked."valid" ORDER BY checked."ord"`,
  ].join(" ");
}

export const planFtthLabelOf = (schema: string, year: string): string =>
  buildQualifiedTableLabel(schema, planFtthTableName(year));
