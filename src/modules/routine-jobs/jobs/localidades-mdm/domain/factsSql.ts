import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { geometriesEqualSql } from "../../shared/geometryCompare";
import { literal } from "../../shared/sqlFragments";
import { LOCALIDAD_COLUMN, TERRITORIAL_UNIT_LOCALITY_NAME } from "../constants";
import { buildOfficialMatchesSql } from "./officialRules";
import { sridSupportedSql } from "./shapeSql";

export interface ShapeLayouts {
  final: TableLayout;
  units: TableLayout;
}

/**
 * The facts the classification reads, one row per MDM code: its shape columns, its official match (with whether its shape equals
 * the stored one) and the INE candidate of a code that has a code and no shape. Read-only. $1 is the target SRID.
 */
export function buildFactsSql(layouts: ShapeLayouts): string {
  const { final, units } = layouts;
  const finalRef = (logical: string): string => `f.${physicalColumn(final, logical)}`;
  const unitRef = (logical: string): string => `uu.${physicalColumn(units, logical)}`;
  const isCensal = `${unitRef(LOCALIDAD_COLUMN.TUT_NAME)} = ${literal(TERRITORIAL_UNIT_LOCALITY_NAME)}`;
  const select = [
    `SELECT ${finalRef(LOCALIDAD_COLUMN.CODE)} AS code, ${finalRef(LOCALIDAD_COLUMN.NAME)} AS name, ${finalRef(LOCALIDAD_COLUMN.NAME_ALIAS)} AS name_alias`,
    `, ${finalRef(LOCALIDAD_COLUMN.OFICIAL)} AS oficial, ${finalRef(LOCALIDAD_COLUMN.ORIGEN)} AS origen`,
    `, ${finalRef(LOCALIDAD_COLUMN.FUENTE)} AS fuente, ${finalRef(LOCALIDAD_COLUMN.CODIGO_FUENTE)} AS codigo_fuente`,
    `, ${finalRef(LOCALIDAD_COLUMN.FUENTE_REF)} AS fuente_ref`,
    `, ${finalRef(LOCALIDAD_COLUMN.GEOMETRY)} IS NOT NULL AS has_shape`,
    `, o.ut_id::text AS official_id, o.ut_iso_code AS official_codigo, o.ut_name AS official_nombre, o.unit_type AS official_fuente`,
    `, o.supported AS official_supported, ${geometriesEqualSql(finalRef(LOCALIDAD_COLUMN.GEOMETRY), "o.shape")} AS official_same_shape`,
    `, fill_ine.ut_id::text AS ine_id, fill_ine.supported AS ine_supported`,
  ].join(" ");
  const from = [
    `FROM ${qualifiedName(final)} AS f`,
    `LEFT JOIN (${buildOfficialMatchesSql(final, units)}) AS o ON o.code = ${finalRef(LOCALIDAD_COLUMN.CODE)}`,
    `LEFT JOIN LATERAL (SELECT ${unitRef(LOCALIDAD_COLUMN.UT_ID)} AS ut_id, ${sridSupportedSql(unitRef(LOCALIDAD_COLUMN.GEOMETRY))} AS supported`,
    `FROM ${qualifiedName(units)} AS uu WHERE ${unitRef(LOCALIDAD_COLUMN.UT_ISO_CODE)} = ${finalRef(LOCALIDAD_COLUMN.CODIGO_FUENTE)}`,
    `AND ${isCensal} AND ${unitRef(LOCALIDAD_COLUMN.GEOMETRY)} IS NOT NULL`,
    `ORDER BY ${unitRef(LOCALIDAD_COLUMN.UT_NAME)}, ${unitRef(LOCALIDAD_COLUMN.UT_ID)} LIMIT 1) AS fill_ine ON true`,
  ].join(" ");
  return `${select} ${from} ORDER BY ${finalRef(LOCALIDAD_COLUMN.CODE)}`;
}
