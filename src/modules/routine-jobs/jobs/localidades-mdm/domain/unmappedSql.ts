import { buildAnalyzeStatement } from "@/core/services/sqlStatements";
import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal, q } from "../../shared/sqlFragments";
import { LOCALIDAD_COLUMN, LOCALIDAD_DATA_COLUMNS, SOURCE_COLUMN, TERRITORIAL_UNIT_LOCALITY_NAME } from "../constants";

const DATES = [LOCALIDAD_COLUMN.DATE_ALTA, LOCALIDAD_COLUMN.DATE_UPDATE] as const;
export const SIN_MAPEO_WRITTEN: readonly string[] = [LOCALIDAD_COLUMN.ID, ...LOCALIDAD_DATA_COLUMNS, ...DATES];
const SOURCE_ALIAS = "u";
const SIN_MAPEO_ALIAS = "s";

/**
 * A geometry source: rows of `layout` whose `matchColumn` equals a sin mapeo localidad_codigo_cnv and whose
 * `geometryColumn` is set. `orderColumns` is the deterministic tie-break when several rows match.
 */
export interface GeometrySource {
  layout: TableLayout;
  matchColumn: string;
  geometryColumn: string;
  nameColumn: string;
  orderColumns: readonly string[];
  scopeSql: string | null;
}

const sourceRef = (layout: TableLayout, logical: string): string =>
  `${SOURCE_ALIAS}.${physicalColumn(layout, logical)}`;

export const ineGeometrySourceOf = (unidades: TableLayout): GeometrySource => ({
  layout: unidades,
  matchColumn: LOCALIDAD_COLUMN.UT_ISO_CODE,
  geometryColumn: LOCALIDAD_COLUMN.GEOMETRY,
  nameColumn: LOCALIDAD_COLUMN.FT_NAME,
  orderColumns: [LOCALIDAD_COLUMN.FT_NAME, SOURCE_COLUMN.UT_ID],
  scopeSql: `${sourceRef(unidades, LOCALIDAD_COLUMN.TUT_NAME)} = ${literal(TERRITORIAL_UNIT_LOCALITY_NAME)}`,
});

export const correoGeometrySourceOf = (correo: TableLayout): GeometrySource => ({
  layout: correo,
  matchColumn: LOCALIDAD_COLUMN.CODLOC_COR,
  geometryColumn: LOCALIDAD_COLUMN.THE_GEOM,
  nameColumn: LOCALIDAD_COLUMN.FUENTE,
  orderColumns: [LOCALIDAD_COLUMN.FUENTE, SOURCE_COLUMN.CORREO_ID],
  scopeSql: null,
});

/** Source rows that can match a sin mapeo cnv value ($1) and carry a geometry: the scope of every source read. */
const candidatesWhereSql = (source: GeometrySource): string => {
  const parts = [
    `${sourceRef(source.layout, source.matchColumn)} = ANY($1::text[])`,
    `${sourceRef(source.layout, source.geometryColumn)} IS NOT NULL`,
  ];
  if (source.scopeSql !== null) parts.push(source.scopeSql);
  return parts.join(" AND ");
};

/** Predicate between one source row (alias u) and one sin mapeo row (alias s), with the source geometry set. */
function sourceMatchSql(source: GeometrySource, sinMapeo: TableLayout): string {
  const parts = [
    `${sourceRef(source.layout, source.matchColumn)} = ${SIN_MAPEO_ALIAS}.${physicalColumn(sinMapeo, LOCALIDAD_COLUMN.CODIGO_CNV)}`,
    `${sourceRef(source.layout, source.geometryColumn)} IS NOT NULL`,
  ];
  if (source.scopeSql !== null) parts.push(source.scopeSql);
  return parts.join(" AND ");
}

export const buildLockSinMapeoSql = (sinMapeo: TableLayout): string =>
  `LOCK TABLE ${qualifiedName(sinMapeo)} IN SHARE ROW EXCLUSIVE MODE`;

export const buildFinalCodesSql = (final: TableLayout): string =>
  [
    `SELECT ${physicalColumn(final, LOCALIDAD_COLUMN.CODE)} AS ${q("code")}`,
    `, ${physicalColumn(final, LOCALIDAD_COLUMN.NAME)} AS ${q("name")}`,
    `FROM ${qualifiedName(final)}`,
  ].join(" ");

export const buildViewCodesSql = (views: readonly TableLayout[]): string =>
  views
    .map((view) => `SELECT ${physicalColumn(view, LOCALIDAD_COLUMN.CODE)} AS ${q("code")} FROM ${qualifiedName(view)}`)
    .join(" UNION ");

export const buildSinMapeoRowsSql = (sinMapeo: TableLayout): string =>
  [
    `SELECT ${physicalColumn(sinMapeo, LOCALIDAD_COLUMN.CODE)} AS ${q("code")}`,
    `, ${physicalColumn(sinMapeo, LOCALIDAD_COLUMN.NAME)} AS ${q("name")}`,
    `, ${physicalColumn(sinMapeo, LOCALIDAD_COLUMN.CODIGO_CNV)} AS ${q("cnv")}`,
    `, (${physicalColumn(sinMapeo, LOCALIDAD_COLUMN.GEOMETRY)} IS NOT NULL) AS ${q("has_geometry")}`,
    `FROM ${qualifiedName(sinMapeo)}`,
  ].join(" ");

/** The codes of a source with a geometry, among the localidad_codigo_cnv values passed as $1. */
export function buildSourceCodesSql(source: GeometrySource): string {
  return [
    `SELECT DISTINCT ${sourceRef(source.layout, source.matchColumn)} AS ${q("code")}`,
    `FROM ${qualifiedName(source.layout)} AS ${SOURCE_ALIAS}`,
    `WHERE ${candidatesWhereSql(source)}`,
  ].join(" ");
}

/** Candidate source rows whose SRID is 0 or unknown: they cannot be transformed. Values in use are $1. */
export function buildUnsupportedSridSql(source: GeometrySource): string {
  const geometry = sourceRef(source.layout, source.geometryColumn);
  return [
    `SELECT count(*) AS ${q("unsupported")}`,
    `FROM ${qualifiedName(source.layout)} AS ${SOURCE_ALIAS}`,
    `WHERE ${candidatesWhereSql(source)}`,
    `AND (ST_SRID(${geometry}) = 0 OR NOT EXISTS (SELECT 1 FROM spatial_ref_sys AS s WHERE s.srid = ST_SRID(${geometry})))`,
  ].join(" ");
}

export function buildInsertUnmappedSql(final: TableLayout, sinMapeo: TableLayout, views: readonly TableLayout[]): string {
  const targets = SIN_MAPEO_WRITTEN.map((column) => physicalColumn(sinMapeo, column)).join(", ");
  const sources = SIN_MAPEO_WRITTEN.map((column) => `f.${physicalColumn(final, column)}`).join(", ");
  const finalCode = `f.${physicalColumn(final, LOCALIDAD_COLUMN.CODE)}`;
  const notInViews = views
    .map(
      (view) =>
        `NOT EXISTS (SELECT 1 FROM ${qualifiedName(view)} AS v WHERE v.${physicalColumn(view, LOCALIDAD_COLUMN.CODE)} = ${finalCode})`
    )
    .join(" AND ");
  const notInSinMapeo = `NOT EXISTS (SELECT 1 FROM ${qualifiedName(sinMapeo)} AS s WHERE s.${physicalColumn(sinMapeo, LOCALIDAD_COLUMN.CODE)} = ${finalCode})`;
  return [
    `WITH "inserted" AS (INSERT INTO ${qualifiedName(sinMapeo)} (${targets})`,
    `SELECT ${sources} FROM ${qualifiedName(final)} AS f`,
    `WHERE ${notInViews} AND ${notInSinMapeo} RETURNING 1)`,
    `SELECT count(*) AS "inserted" FROM "inserted"`,
  ].join(" ");
}

/** Sets geometry and fuente_geometria only where the geometry is NULL; a fuente already set is kept. */
export function buildFillGeometrySql(sinMapeo: TableLayout, source: GeometrySource, srid: number): string {
  const geometry = physicalColumn(sinMapeo, LOCALIDAD_COLUMN.GEOMETRY);
  const fuente = physicalColumn(sinMapeo, LOCALIDAD_COLUMN.FUENTE_GEOMETRIA);
  const match = sourceMatchSql(source, sinMapeo);
  const from = `FROM ${qualifiedName(source.layout)} AS ${SOURCE_ALIAS}`;
  const order = source.orderColumns.map((column) => sourceRef(source.layout, column)).join(", ");
  const candidate = [
    `SELECT ST_Multi(ST_Transform(${sourceRef(source.layout, source.geometryColumn)}, ${srid}))`,
    `, COALESCE(${SIN_MAPEO_ALIAS}.${fuente}, ${sourceRef(source.layout, source.nameColumn)})`,
    `${from} WHERE ${match}`,
    `ORDER BY ${order} LIMIT 1`,
  ].join(" ");
  return [
    `WITH "updated" AS (UPDATE ${qualifiedName(sinMapeo)} AS ${SIN_MAPEO_ALIAS} SET (${geometry}, ${fuente}) = (${candidate})`,
    `WHERE ${SIN_MAPEO_ALIAS}.${geometry} IS NULL AND ${SIN_MAPEO_ALIAS}.${physicalColumn(sinMapeo, LOCALIDAD_COLUMN.CODIGO_CNV)} IS NOT NULL`,
    `AND EXISTS (SELECT 1 ${from} WHERE ${match}) RETURNING 1)`,
    `SELECT count(*) AS "updated" FROM "updated"`,
  ].join(" ");
}

export const buildAnalyzeSinMapeoSql = (sinMapeo: TableLayout): string =>
  buildAnalyzeStatement(sinMapeo.schema, sinMapeo.table);
