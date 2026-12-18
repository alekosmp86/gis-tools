import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TableLayout } from "@/modules/routine-jobs/jobs/actualizar-padron/domain/layouts";
import { LOCALIDAD_COLUMN } from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import { buildOfficialMatchesSql } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/officialRules";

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
  CREATE TABLE carto.locality_mdm (code text PRIMARY KEY, iso_code text, name_alias text, system_code_tlk text);
  CREATE TABLE carto.mv_territorial_unit_full (
    ut_id integer, ut_iso_code text, ut_name text, tut_name text, vmcp_code_dpto text, geometry geometry
  );
`;

const identityOf = (names: readonly string[]): Record<string, string> => Object.fromEntries(names.map((name) => [name, name]));

const FINAL: TableLayout = {
  schema: "carto",
  table: "locality_mdm",
  columns: identityOf([LOCALIDAD_COLUMN.CODE, LOCALIDAD_COLUMN.ISO_CODE, LOCALIDAD_COLUMN.NAME_ALIAS, LOCALIDAD_COLUMN.SYSTEM_CODE_TLK]),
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

type Row = Record<string, unknown>;

describe("official rules on PGlite (LG-9)", () => {
  let database: PGlite;

  beforeAll(async () => {
    database = new PGlite();
    await database.exec(POSTGIS_STUBS_SQL);
    await database.exec(SCHEMA_SQL);
    await database.exec(`
      INSERT INTO carto.locality_mdm (code, iso_code, name_alias, system_code_tlk) VALUES
        ('AA001', 'AA', 'ALFA', NULL),
        ('BB002', 'BB', 'BETA', 'T9'),
        ('CC003', 'CC', 'DELTA', NULL),
        ('DD004', 'DD', 'CUATRO', NULL),
        ('EE005', 'EE', 'CINCO', NULL),
        ('FF006', 'FF', 'SEIS', NULL);
      INSERT INTO carto.mv_territorial_unit_full (ut_id, ut_iso_code, ut_name, tut_name, vmcp_code_dpto, geometry) VALUES
        (10, 'AA001', 'Alfa Centro', 'LOCALIDAD CENSAL', 'AA', '4326:P10'),
        (3, 'AA777', 'ALFA', 'LOCALIDAD CATASTRAL', 'AA', '4326:K3'),
        (11, 'BBT9', 'Beta Centro', 'LOCALIDAD CENSAL', 'BB', '4326:P11'),
        (4, 'BB444', 'BETA', 'LOCALIDAD CATASTRAL', 'BB', '4326:K4'),
        (12, 'CC555', 'DELTA', 'LOCALIDAD CATASTRAL', 'CC', '4326:K12'),
        (9, 'CC556', 'DELTA', 'LOCALIDAD CATASTRAL', 'CC', '4326:K9'),
        (13, 'DD004', 'CUATRO', 'OTRA', 'DD', '4326:O13'),
        (14, 'EE005', 'CINCO', 'LOCALIDAD CENSAL', 'EE', NULL),
        (15, 'FF777', 'SEIS', 'LOCALIDAD CATASTRAL', 'FF', '0:Z15');
    `);
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    await database.close();
  }, SETUP_TIMEOUT_MS);

  it("should pick rule 1, 2 or 3 per code, the lowest rule when several match, the lowest ut_id on a tie, and no row for no match, NULL geometry or another unit type", async () => {
    const result = await database.query<Row>(buildOfficialMatchesSql(FINAL, UNITS), [TARGET_SRID]);

    expect(result.rows).toEqual([
      {
        code: "AA001",
        rule: 1,
        ut_id: 10,
        ut_iso_code: "AA001",
        ut_name: "Alfa Centro",
        unit_type: "LOCALIDAD CENSAL",
        supported: true,
        shape: "32721:P10",
      },
      {
        code: "BB002",
        rule: 2,
        ut_id: 11,
        ut_iso_code: "BBT9",
        ut_name: "Beta Centro",
        unit_type: "LOCALIDAD CENSAL",
        supported: true,
        shape: "32721:P11",
      },
      {
        code: "CC003",
        rule: 3,
        ut_id: 9,
        ut_iso_code: "CC556",
        ut_name: "DELTA",
        unit_type: "LOCALIDAD CATASTRAL",
        supported: true,
        shape: "32721:K9",
      },
      {
        code: "FF006",
        rule: 3,
        ut_id: 15,
        ut_iso_code: "FF777",
        ut_name: "SEIS",
        unit_type: "LOCALIDAD CATASTRAL",
        supported: false,
        shape: null,
      },
    ]);
  });
});
