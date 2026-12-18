import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TableLayout } from "@/modules/routine-jobs/jobs/actualizar-padron/domain/layouts";
import { LOCALIDAD_COLUMN, SHAPE_COLUMNS } from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import { buildOfficialMatchesSql } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/officialRules";
import { buildApplyChoiceSql, buildFillSql, buildUpdateOfficialSql } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/geometriaWriteSql";
import {
  buildCreatePreviousRowsSql,
  buildFillPreviousRowsSql,
  buildRevertGuardedRestoreSql,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/revertSql";
import { ineCandidateSourceOf } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/candidateSql";

const SETUP_TIMEOUT_MS = 60_000;
const TARGET_SRID = 32721;

/* PostGIS is not needed: a geometry is "SRID:payload", ST_SRID reads the SRID, ST_Transform retags the payload with the target SRID. */
const POSTGIS_STUBS_SQL = `
  CREATE DOMAIN geometry AS text;
  CREATE TABLE spatial_ref_sys (srid integer PRIMARY KEY);
  INSERT INTO spatial_ref_sys VALUES (32721), (4326);
  CREATE FUNCTION ST_SRID(geometry) RETURNS integer AS $$ SELECT split_part($1::text, ':', 1)::integer $$ LANGUAGE sql;
  CREATE FUNCTION ST_Transform(geometry, integer) RETURNS geometry AS $$ SELECT ($2::text || ':' || split_part($1::text, ':', 2))::geometry $$ LANGUAGE sql;
  CREATE FUNCTION ST_Multi(geometry) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
`;

const SCHEMA_SQL = `
  CREATE SCHEMA carto;
  CREATE TABLE carto.locality_mdm (
    code text PRIMARY KEY, name text, iso_code text, name_alias text, system_code_tlk text, date_alta date, date_update date,
    oficial boolean, origen text, fuente text, codigo_fuente text, nombre_fuente text, fuente_ref text, geometry geometry,
    date_update_geometria date
  );
  CREATE TABLE carto.mv_territorial_unit_full (
    ut_id integer, ut_iso_code text, ut_name text, tut_name text, vmcp_code_dpto text, geometry geometry
  );
`;

const identityOf = (names: readonly string[]): Record<string, string> => Object.fromEntries(names.map((name) => [name, name]));

const FINAL: TableLayout = {
  schema: "carto",
  table: "locality_mdm",
  columns: identityOf([
    LOCALIDAD_COLUMN.CODE,
    LOCALIDAD_COLUMN.NAME,
    LOCALIDAD_COLUMN.ISO_CODE,
    LOCALIDAD_COLUMN.NAME_ALIAS,
    LOCALIDAD_COLUMN.SYSTEM_CODE_TLK,
    LOCALIDAD_COLUMN.DATE_ALTA,
    LOCALIDAD_COLUMN.DATE_UPDATE,
    ...SHAPE_COLUMNS,
  ]),
};

const UNITS: TableLayout = {
  schema: "carto",
  table: "mv_territorial_unit_full",
  columns: identityOf([
    LOCALIDAD_COLUMN.UT_ID,
    LOCALIDAD_COLUMN.UT_ISO_CODE,
    LOCALIDAD_COLUMN.UT_NAME,
    LOCALIDAD_COLUMN.TUT_NAME,
    LOCALIDAD_COLUMN.VMCP_CODE_DPTO,
    LOCALIDAD_COLUMN.GEOMETRY,
  ]),
};

const OFFICIAL_SQL = buildOfficialMatchesSql(FINAL, UNITS);
const INE_SPEC = ineCandidateSourceOf(UNITS);

type Row = Record<string, unknown>;

const STATE_SQL =
  "SELECT code, oficial, origen, fuente, codigo_fuente, nombre_fuente, fuente_ref, geometry FROM carto.locality_mdm ORDER BY code";

const FINAL_SEED_SQL = `
  INSERT INTO carto.locality_mdm (code, name, iso_code, name_alias, system_code_tlk, date_alta, date_update,
    oficial, origen, fuente, codigo_fuente, nombre_fuente, fuente_ref, geometry, date_update_geometria) VALUES
    ('AA001', 'Alfa', 'AA', 'ALFA', NULL, '2025-01-01', '2025-01-01', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    ('BB002', 'Beta', 'BB', 'BETA', 'T9', '2025-01-01', '2025-01-01', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    ('PEND1', 'Pendiente', 'PP', 'PEND', NULL, '2025-01-01', '2025-01-01', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    ('DD004', 'Cuatro', 'DD', 'DELTA2', NULL, '2025-01-01', '2025-01-01', NULL, NULL, NULL, 'DD9', NULL, NULL, NULL, NULL),
    ('EE001', 'Zeta', 'EE', 'ZETA', NULL, '2025-01-01', '2025-01-01', false, 'automatico', 'ANC', 'X1', 'VIEJO', '3', '4326:OLDE', '2025-01-01'),
    ('FF001', 'Eta', 'FF', 'ETA', NULL, '2025-01-01', '2025-01-01', true, 'automatico', 'LOCALIDAD CENSAL', 'FF001', 'Eta', '6', '32721:OLD', '2025-01-01'),
    ('HH001', 'Kappa', 'HH', 'KAPPA', NULL, '2025-01-01', '2025-01-01', NULL, NULL, NULL, 'GG9', NULL, NULL, NULL, NULL),
    ('II001', 'Teta', 'II', 'TETA', NULL, '2025-01-01', '2025-01-01', false, 'automatico', 'CORREO', 'II2', 'TETA', '3', '4326:OLD2', '2025-01-01'),
    ('KK001', 'Kilo', 'KK', 'KILO', NULL, '2025-01-01', '2025-01-01', false, 'manual', 'INE', 'GG9', 'Iota', '7', '32721:KEEP', '2025-01-01'),
    ('MM001', 'Mike', 'MM', 'MIKE', NULL, '2025-01-01', '2025-01-01', false, 'manual', 'INE', 'GG9', 'Iota', '7', '32721:MAN', '2025-01-01'),
    ('NN001', 'Nueve', 'NN', 'NUEVE', NULL, '2025-01-01', '2025-01-01', NULL, 'manual', 'MANUAL', 'GG9', NULL, NULL, NULL, NULL);
  INSERT INTO carto.mv_territorial_unit_full (ut_id, ut_iso_code, ut_name, tut_name, vmcp_code_dpto, geometry) VALUES
    (10, 'AA001', 'Alfa Centro', 'LOCALIDAD CENSAL', 'AA', '4326:P10'),
    (11, 'BBT9', 'Beta Centro', 'LOCALIDAD CENSAL', 'BB', '4326:P11'),
    (5, 'EE001', 'Zeta', 'LOCALIDAD CENSAL', 'EE', '4326:P5'),
    (6, 'FF001', 'Eta', 'LOCALIDAD CENSAL', 'FF', '4326:P6'),
    (7, 'GG9', 'Iota', 'LOCALIDAD CENSAL', 'GG', '4326:G9'),
    (12, 'MM001', 'Mike', 'LOCALIDAD CENSAL', 'MM', '4326:P12');
`;

describe("geometria write SQL on PGlite (LG-11, LG-12, LG-13)", () => {
  let database: PGlite;

  beforeAll(async () => {
    database = new PGlite();
    await database.exec(POSTGIS_STUBS_SQL);
    await database.exec(SCHEMA_SQL);
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    await database.close();
  }, SETUP_TIMEOUT_MS);

  beforeEach(async () => {
    await database.exec("TRUNCATE carto.locality_mdm, carto.mv_territorial_unit_full;");
    await database.exec(FINAL_SEED_SQL);
  });

  it("should update the official shape of each matched code, and let an official match replace a manual row with a shape", async () => {
    const updated = await database.query<{ updated: number }>(buildUpdateOfficialSql(FINAL, OFFICIAL_SQL), [
      TARGET_SRID,
      ["AA001", "BB002", "EE001", "FF001", "MM001"],
    ]);
    const state = await database.query<Row>(STATE_SQL);

    expect(Number(updated.rows[0].updated)).toBe(5);
    expect(state.rows).toEqual([
      { code: "AA001", oficial: true, origen: "automatico", fuente: "LOCALIDAD CENSAL", codigo_fuente: "AA001", nombre_fuente: "Alfa Centro", fuente_ref: "10", geometry: "32721:P10" },
      { code: "BB002", oficial: true, origen: "automatico", fuente: "LOCALIDAD CENSAL", codigo_fuente: "BBT9", nombre_fuente: "Beta Centro", fuente_ref: "11", geometry: "32721:P11" },
      { code: "DD004", oficial: null, origen: null, fuente: null, codigo_fuente: "DD9", nombre_fuente: null, fuente_ref: null, geometry: null },
      { code: "EE001", oficial: true, origen: "automatico", fuente: "LOCALIDAD CENSAL", codigo_fuente: "EE001", nombre_fuente: "Zeta", fuente_ref: "5", geometry: "32721:P5" },
      { code: "FF001", oficial: true, origen: "automatico", fuente: "LOCALIDAD CENSAL", codigo_fuente: "FF001", nombre_fuente: "Eta", fuente_ref: "6", geometry: "32721:P6" },
      { code: "HH001", oficial: null, origen: null, fuente: null, codigo_fuente: "GG9", nombre_fuente: null, fuente_ref: null, geometry: null },
      { code: "II001", oficial: false, origen: "automatico", fuente: "CORREO", codigo_fuente: "II2", nombre_fuente: "TETA", fuente_ref: "3", geometry: "4326:OLD2" },
      { code: "KK001", oficial: false, origen: "manual", fuente: "INE", codigo_fuente: "GG9", nombre_fuente: "Iota", fuente_ref: "7", geometry: "32721:KEEP" },
      { code: "MM001", oficial: true, origen: "automatico", fuente: "LOCALIDAD CENSAL", codigo_fuente: "MM001", nombre_fuente: "Mike", fuente_ref: "12", geometry: "32721:P12" },
      { code: "NN001", oficial: null, origen: "manual", fuente: "MANUAL", codigo_fuente: "GG9", nombre_fuente: null, fuente_ref: null, geometry: null },
      { code: "PEND1", oficial: null, origen: null, fuente: null, codigo_fuente: null, nombre_fuente: null, fuente_ref: null, geometry: null },
    ]);
  });

  it("should fill from INE and choose a candidate only on rows with no shape, then revert the touched rows with guarded lines that skip a row edited after the run", async () => {
    const touched = ["HH001", "NN001", "PEND1"];
    const lines = await database.transaction(async (tx) => {
      await tx.exec(buildCreatePreviousRowsSql(FINAL));
      await tx.query(buildFillPreviousRowsSql(FINAL), [touched]);
      const filled = await tx.query<{ updated: number }>(buildFillSql(FINAL, INE_SPEC), [TARGET_SRID, ["HH001", "KK001", "NN001"]]);
      const chosen = await tx.query<Row>(buildApplyChoiceSql(FINAL, INE_SPEC), [TARGET_SRID, "7", "PEND1"]);
      const chosenAgain = await tx.query<Row>(buildApplyChoiceSql(FINAL, INE_SPEC), [TARGET_SRID, "7", "HH001"]);
      const restore = await tx.query<{ line: string }>(buildRevertGuardedRestoreSql(FINAL));
      expect(Number(filled.rows[0].updated)).toBe(2);
      expect(chosen.rows).toEqual([{ code: "PEND1", chosenCode: "GG9", chosenName: "Iota" }]);
      expect(chosenAgain.rows).toEqual([]);
      return restore.rows.map((row) => row.line);
    });
    const afterRun = await database.query<Row>(STATE_SQL);
    await database.exec("UPDATE carto.locality_mdm SET fuente_ref = '99' WHERE code = 'NN001';");
    for (const line of lines) await database.exec(line);
    const reverted = await database.query<Row>(STATE_SQL);

    expect(afterRun.rows.find((row) => row.code === "NN001")).toEqual({
      code: "NN001", oficial: false, origen: "manual", fuente: "MANUAL", codigo_fuente: "GG9", nombre_fuente: "Iota", fuente_ref: "7", geometry: "32721:G9",
    });
    expect(lines).toHaveLength(3);
    expect(reverted.rows.find((row) => row.code === "HH001")).toEqual({
      code: "HH001", oficial: null, origen: null, fuente: null, codigo_fuente: "GG9", nombre_fuente: null, fuente_ref: null, geometry: null,
    });
    expect(reverted.rows.find((row) => row.code === "PEND1")).toEqual({
      code: "PEND1", oficial: null, origen: null, fuente: null, codigo_fuente: null, nombre_fuente: null, fuente_ref: null, geometry: null,
    });
    expect(reverted.rows.find((row) => row.code === "NN001")).toEqual({
      code: "NN001", oficial: false, origen: "manual", fuente: "MANUAL", codigo_fuente: "GG9", nombre_fuente: "Iota", fuente_ref: "99", geometry: "32721:G9",
    });
  });
});
