import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TableLayout } from "@/modules/routine-jobs/jobs/actualizar-padron/domain/layouts";
import { LOCALIDAD_COLUMN, SHAPE_COLUMNS } from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import { ineCandidateSourceOf } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/candidateSql";
import { buildApplyChoiceSql } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/geometriaWriteSql";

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
    code text PRIMARY KEY, oficial boolean, origen text, fuente text, codigo_fuente text, nombre_fuente text,
    fuente_ref text, geometry geometry, date_update_geometria date
  );
  CREATE TABLE carto.mv_territorial_unit_full (
    ut_id integer, ut_iso_code text, tut_name text, ut_name text, geometry geometry
  );
`;

const identityOf = (names: readonly string[]): Record<string, string> => Object.fromEntries(names.map((name) => [name, name]));

const FINAL: TableLayout = {
  schema: "carto",
  table: "locality_mdm",
  columns: identityOf([LOCALIDAD_COLUMN.CODE, ...SHAPE_COLUMNS]),
};

const UNIDADES: TableLayout = {
  schema: "carto",
  table: "mv_territorial_unit_full",
  columns: identityOf([
    LOCALIDAD_COLUMN.UT_ID,
    LOCALIDAD_COLUMN.UT_ISO_CODE,
    LOCALIDAD_COLUMN.TUT_NAME,
    LOCALIDAD_COLUMN.UT_NAME,
    LOCALIDAD_COLUMN.GEOMETRY,
  ]),
};

const INE_SPEC = ineCandidateSourceOf(UNIDADES);

type Row = Record<string, unknown>;

const SHAPE_STATE_SQL =
  "SELECT code, oficial, origen, fuente, codigo_fuente, nombre_fuente, fuente_ref, geometry FROM carto.locality_mdm ORDER BY code";

describe("choice SQL on PGlite (LM-30, LM-31)", () => {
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
    await database.exec(`
      TRUNCATE carto.locality_mdm, carto.mv_territorial_unit_full;
      INSERT INTO carto.locality_mdm (code, oficial, origen, fuente, codigo_fuente, nombre_fuente, fuente_ref, geometry, date_update_geometria) VALUES
        ('PRIMA', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
        ('CNVSET', NULL, NULL, NULL, 'YA1', NULL, NULL, NULL, NULL),
        ('OTHER', false, 'automatico', 'MANUAL', NULL, NULL, NULL, '4326:KEEPGEO', NULL);
      INSERT INTO carto.mv_territorial_unit_full (ut_id, ut_iso_code, tut_name, ut_name, geometry) VALUES
        (4, 'P1', 'LOCALIDAD CENSAL', 'Alfa Centro', '4326:INEGEO4'),
        (5, 'P1', 'LOCALIDAD CENSAL', 'Alfa Norte', '4326:INEGEO5'),
        (6, 'Q2', 'OTRA', 'No Censal', '4326:NOPE');
    `);
  });

  it("should set origen manual, fuente, code, name and geometry from the chosen INE entry only on a row with no code and no shape, and only for an in-scope entry", async () => {
    const applied = await database.query<Row>(buildApplyChoiceSql(FINAL, INE_SPEC), [TARGET_SRID, "4", "PRIMA"]);
    const again = await database.query<Row>(buildApplyChoiceSql(FINAL, INE_SPEC), [TARGET_SRID, "4", "PRIMA"]);
    const alreadyCoded = await database.query<Row>(buildApplyChoiceSql(FINAL, INE_SPEC), [TARGET_SRID, "4", "CNVSET"]);
    const outOfScope = await database.query<Row>(buildApplyChoiceSql(FINAL, INE_SPEC), [TARGET_SRID, "6", "OTHER"]);
    const state = await database.query<Row>(SHAPE_STATE_SQL);

    expect(applied.rows).toEqual([{ code: "PRIMA", chosenCode: "P1", chosenName: "Alfa Centro" }]);
    expect(again.rows).toEqual([]);
    expect(alreadyCoded.rows).toEqual([]);
    expect(outOfScope.rows).toEqual([]);
    expect(state.rows).toEqual([
      { code: "CNVSET", oficial: null, origen: null, fuente: null, codigo_fuente: "YA1", nombre_fuente: null, fuente_ref: null, geometry: null },
      { code: "OTHER", oficial: false, origen: "automatico", fuente: "MANUAL", codigo_fuente: null, nombre_fuente: null, fuente_ref: null, geometry: "4326:KEEPGEO" },
      { code: "PRIMA", oficial: false, origen: "manual", fuente: "INE", codigo_fuente: "P1", nombre_fuente: "Alfa Centro", fuente_ref: "4", geometry: "32721:INEGEO4" },
    ]);
  });
});
