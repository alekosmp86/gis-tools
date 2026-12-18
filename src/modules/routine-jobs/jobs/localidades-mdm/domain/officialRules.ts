import { physicalColumn, qualifiedName, type TableLayout } from "../../actualizar-padron/domain/layouts";
import { literal } from "../../shared/sqlFragments";
import {
  LOCALIDAD_COLUMN,
  TERRITORIAL_UNIT_CATASTRAL_NAME,
  TERRITORIAL_UNIT_LOCALITY_NAME,
} from "../constants";
import { sridSupportedSql, targetShapeSql } from "./shapeSql";

const OFFICIAL_RULE = { CODE: 1, ISO_AND_TLK: 2, CATASTRAL_NAME: 3 } as const;

/**
 * LG-9: the official unit of every MDM code, one row per code, with its shape in the SRID $1. Rule 1: the code is the unit's
 * iso code (LOCALIDAD CENSAL). Rule 2: iso_code || system_code_tlk is it (LOCALIDAD CENSAL). Rule 3: the first two letters
 * are the unit's department code and the alias is its name (LOCALIDAD CATASTRAL). The lowest rule wins; ties go to the lowest ut_id.
 */
export function buildOfficialMatchesSql(final: TableLayout, units: TableLayout): string {
  const finalRef = (logical: string): string => `f.${physicalColumn(final, logical)}`;
  const unitRef = (logical: string): string => `u.${physicalColumn(units, logical)}`;
  const isCensal = `${unitRef(LOCALIDAD_COLUMN.TUT_NAME)} = ${literal(TERRITORIAL_UNIT_LOCALITY_NAME)}`;
  const isCatastral = `${unitRef(LOCALIDAD_COLUMN.TUT_NAME)} = ${literal(TERRITORIAL_UNIT_CATASTRAL_NAME)}`;
  const unitIsoCode = unitRef(LOCALIDAD_COLUMN.UT_ISO_CODE);
  const code = finalRef(LOCALIDAD_COLUMN.CODE);
  const isoAndTlk = `${finalRef(LOCALIDAD_COLUMN.ISO_CODE)} || ${finalRef(LOCALIDAD_COLUMN.SYSTEM_CODE_TLK)}`;
  const rule = [
    `CASE WHEN ${unitIsoCode} = ${code} AND ${isCensal} THEN ${OFFICIAL_RULE.CODE}`,
    `WHEN ${isCensal} AND ${unitIsoCode} = ${isoAndTlk} THEN ${OFFICIAL_RULE.ISO_AND_TLK}`,
    `ELSE ${OFFICIAL_RULE.CATASTRAL_NAME} END`,
  ].join(" ");
  const matchesOfCensal = `${isCensal} AND (${unitIsoCode} = ${code} OR ${unitIsoCode} = ${isoAndTlk})`;
  const matchesOfCatastral = `${isCatastral} AND LEFT(${code}, 2) = ${unitRef(LOCALIDAD_COLUMN.VMCP_CODE_DPTO)} AND ${finalRef(LOCALIDAD_COLUMN.NAME_ALIAS)} = ${unitRef(LOCALIDAD_COLUMN.UT_NAME)}`;
  const ranked = [
    `SELECT DISTINCT ON (${code}) ${code} AS code, ${rule} AS rule`,
    `, ${unitRef(LOCALIDAD_COLUMN.UT_ID)} AS ut_id, ${unitIsoCode} AS ut_iso_code, ${unitRef(LOCALIDAD_COLUMN.UT_NAME)} AS ut_name`,
    `, ${unitRef(LOCALIDAD_COLUMN.TUT_NAME)} AS unit_type, ${sridSupportedSql(unitRef(LOCALIDAD_COLUMN.GEOMETRY))} AS supported`,
    `, ${unitRef(LOCALIDAD_COLUMN.GEOMETRY)} AS source_shape`,
    `FROM ${qualifiedName(final)} AS f`,
    `JOIN ${qualifiedName(units)} AS u ON ${unitRef(LOCALIDAD_COLUMN.GEOMETRY)} IS NOT NULL`,
    `AND (${matchesOfCensal} OR ${matchesOfCatastral})`,
    `ORDER BY ${code}, ${rule}, ${unitRef(LOCALIDAD_COLUMN.UT_ID)}`,
  ].join(" ");
  return [
    `SELECT m.code, m.rule, m.ut_id, m.ut_iso_code, m.ut_name, m.unit_type, m.supported`,
    `, ${targetShapeSql("m.source_shape", "m.supported")} AS shape`,
    `FROM (${ranked}) AS m`,
  ].join(" ");
}
