import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TableLayout } from "@/modules/routine-jobs/jobs/actualizar-padron/domain/layouts";
import { LOCALIDAD_COLUMN, SHAPE_COLUMNS } from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import { buildShapeWriteSql } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/geometriaWriteSql";
import {
  buildCreatePreviousRowsSql,
  buildFillPreviousRowsSql,
  buildRevertGuardedRestoreSql,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/revertSql";

const SETUP_TIMEOUT_MS = 60_000;
const TARGET_SRID = 32721;
const FEATURE_SRID = 4326;
const LABEL = "Shape CGEO";

/* PostGIS is not needed: a geometry is "SRID:payload"; the GeoJSON text carries its payload in a "marker" member. */
const POSTGIS_STUBS_SQL = `
  CREATE DOMAIN geometry AS text;
  CREATE FUNCTION ST_GeomFromGeoJSON(text) RETURNS geometry AS $$ SELECT ('0:' || ($1::json ->> 'marker'))::geometry $$ LANGUAGE sql;
  CREATE FUNCTION ST_SetSRID(geometry, integer) RETURNS geometry AS $$ SELECT ($2::text || ':' || split_part($1::text, ':', 2))::geometry $$ LANGUAGE sql;
  CREATE FUNCTION ST_Transform(geometry, integer) RETURNS geometry AS $$ SELECT ($2::text || ':' || split_part($1::text, ':', 2))::geometry $$ LANGUAGE sql;
  CREATE FUNCTION ST_Multi(geometry) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_MakeValid(geometry) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_CollectionExtract(geometry, integer) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
`;

const SCHEMA_SQL = `
  CREATE SCHEMA carto;
  CREATE TABLE carto.locality_mdm (
    code text PRIMARY KEY, name text, iso_code text, name_alias text, system_code_tlk text, date_alta date, date_update date,
    oficial boolean, origen text, fuente text, codigo_fuente text, nombre_fuente text, fuente_ref text, geometry geometry,
    date_update_geometria date
  );
`;

const identityOf = (names: readonly string[]): Record<string, string> => Object.fromEntries(names.map((name) => [name, name]));

const FINAL: TableLayout = {
  schema: "carto",
  table: "locality_mdm",
  columns: identityOf([LOCALIDAD_COLUMN.CODE, ...SHAPE_COLUMNS]),
};

type Row = Record<string, unknown>;

const STATE_SQL =
  "SELECT code, oficial, origen, fuente, codigo_fuente, nombre_fuente, fuente_ref, geometry FROM carto.locality_mdm ORDER BY code";

const RECORDS = JSON.stringify([
  { code: "AA001", codigo: "AA1", nombre: "Alfa Shape", fill: true, geometry: '{"type":"Polygon","marker":"S1"}' },
  { code: "BB002", codigo: "BB2", nombre: "Beta Shape", fill: false, geometry: '{"type":"Polygon","marker":"S2"}' },
  { code: "DD004", codigo: "DD9", nombre: "Cuatro Shape", fill: true, geometry: '{"type":"Polygon","marker":"S4"}' },
  { code: "FF006", codigo: "FF1", nombre: "Oficial Shape", fill: false, geometry: '{"type":"Polygon","marker":"S6"}' },
]);

const SEED_SQL = `
  INSERT INTO carto.locality_mdm (code, name, iso_code, name_alias, system_code_tlk, date_alta, date_update,
    oficial, origen, fuente, codigo_fuente, nombre_fuente, fuente_ref, geometry, date_update_geometria) VALUES
    ('AA001', 'Alfa', 'AA', 'ALFA', NULL, '2025-01-01', '2025-01-01', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    ('BB002', 'Beta', 'BB', 'BETA', NULL, '2025-01-01', '2025-01-01', false, 'automatico', 'ANC', 'X2', 'VIEJO', '3', '4326:OLD2', '2025-01-01'),
    ('DD004', 'Cuatro', 'DD', 'CUATRO', NULL, '2025-01-01', '2025-01-01', NULL, NULL, 'INE', 'DD9', NULL, NULL, NULL, NULL),
    ('FF006', 'Seis', 'FF', 'SEIS', NULL, '2025-01-01', '2025-01-01', true, 'automatico', 'LOCALIDAD CENSAL', 'FF001', 'Eta', '6', '32721:OFF', '2025-01-01');
`;

const SHAPE_PARAMS = [TARGET_SRID, RECORDS, FEATURE_SRID, LABEL];

describe("shapefile write SQL on PGlite (LG-19, LG-22)", () => {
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
    await database.exec("TRUNCATE carto.locality_mdm;");
    await database.exec(SEED_SQL);
  });

  it("should write the accepted shapes as manual with the shapefile label, keep an existing fuente on a fill, and never overwrite an official row", async () => {
    const written = await database.query<{ updated: number }>(buildShapeWriteSql(FINAL), SHAPE_PARAMS);
    const state = await database.query<Row>(STATE_SQL);

    expect(Number(written.rows[0].updated)).toBe(3);
    expect(state.rows).toEqual([
      { code: "AA001", oficial: false, origen: "manual", fuente: LABEL, codigo_fuente: "AA1", nombre_fuente: "Alfa Shape", fuente_ref: null, geometry: "32721:S1" },
      { code: "BB002", oficial: false, origen: "manual", fuente: LABEL, codigo_fuente: "BB2", nombre_fuente: "Beta Shape", fuente_ref: null, geometry: "32721:S2" },
      { code: "DD004", oficial: false, origen: "manual", fuente: "INE", codigo_fuente: "DD9", nombre_fuente: "Cuatro Shape", fuente_ref: null, geometry: "32721:S4" },
      { code: "FF006", oficial: true, origen: "automatico", fuente: "LOCALIDAD CENSAL", codigo_fuente: "FF001", nombre_fuente: "Eta", fuente_ref: "6", geometry: "32721:OFF" },
    ]);
  });

  it("should restore the rows a shapefile write touched, and leave a row edited after the write as the person left it", async () => {
    const lines = await database.transaction(async (tx) => {
      await tx.exec(buildCreatePreviousRowsSql(FINAL));
      await tx.query(buildFillPreviousRowsSql(FINAL), [["AA001", "BB002", "DD004"]]);
      await tx.query(buildShapeWriteSql(FINAL), SHAPE_PARAMS);
      const restore = await tx.query<{ line: string }>(buildRevertGuardedRestoreSql(FINAL));
      return restore.rows.map((row) => row.line);
    });
    await database.exec("UPDATE carto.locality_mdm SET origen = 'automatico' WHERE code = 'BB002';");
    for (const line of lines) await database.exec(line);
    const state = await database.query<Row>(STATE_SQL);

    expect(lines).toHaveLength(3);
    expect(state.rows).toEqual([
      { code: "AA001", oficial: null, origen: null, fuente: null, codigo_fuente: null, nombre_fuente: null, fuente_ref: null, geometry: null },
      { code: "BB002", oficial: false, origen: "automatico", fuente: LABEL, codigo_fuente: "BB2", nombre_fuente: "Beta Shape", fuente_ref: null, geometry: "32721:S2" },
      { code: "DD004", oficial: null, origen: null, fuente: "INE", codigo_fuente: "DD9", nombre_fuente: null, fuente_ref: null, geometry: null },
      { code: "FF006", oficial: true, origen: "automatico", fuente: "LOCALIDAD CENSAL", codigo_fuente: "FF001", nombre_fuente: "Eta", fuente_ref: "6", geometry: "32721:OFF" },
    ]);
  });
});
