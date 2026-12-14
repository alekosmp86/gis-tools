import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TableLayout } from "@/modules/routine-jobs/jobs/actualizar-padron/domain/layouts";
import {
  LOCALIDAD_COLUMN,
  LOCALIDAD_FINAL_WRITTEN_COLUMNS,
  SOURCE_COLUMN,
} from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import {
  correoGeometrySourceOf,
  buildFillGeometrySql,
  buildInsertUnmappedSql,
  ineGeometrySourceOf,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/unmappedSql";
import {
  buildRevertDeleteInsertedSql,
  buildRevertRestoreLinesSql,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/unmappedRevertSql";

const SETUP_TIMEOUT_MS = 60_000;

/* PostGIS is not needed: geometry is a text domain, ST_Transform tags the value with the SRID it was given, ST_Multi is the identity. */
const POSTGIS_STUBS_SQL = `
  CREATE DOMAIN geometry AS text;
  CREATE FUNCTION ST_Transform(geometry, integer) RETURNS geometry AS $$ SELECT ('T' || $2::text || ':' || $1)::geometry $$ LANGUAGE sql;
  CREATE FUNCTION ST_Multi(geometry) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
`;

const SINGLE_TABLES_SQL = `
  CREATE SCHEMA bdj_carto;
  CREATE SCHEMA carto;
  CREATE TABLE carto.locality_mdm (
    locality_mdm_id integer, code text, name text, iso_code text, name_alias text,
    system_acm text, system_code_acm text, system_tlk text, system_code_tlk text, system_tinco text, system_code_tinco text,
    date_alta date, date_update date
  );
  CREATE TABLE carto.mv_localidad_mdm_con_geometria_full (code text, geometry geometry);
  CREATE TABLE bdj_carto.mv_localidad_mdm_con_geometria_no_oficial (code text, geometry geometry);
  CREATE TABLE bdj_carto.locality_mdm_sin_mapeo (
    locality_mdm_id integer, code text, name text, iso_code text, name_alias text,
    system_acm text, system_code_acm text, system_tlk text, system_code_tlk text, system_tinco text, system_code_tinco text,
    date_alta date, date_update date, localidad_codigo_cnv text, fuente_geometria text, geometry geometry
  );
  CREATE TABLE carto.mv_territorial_unit_full (ut_id integer, ut_iso_code text, tut_name text, ft_name text, geometry geometry);
  CREATE TABLE bdj_carto.correo_localidades_no_oficial (id integer, codloc_cor text, fuente text, the_geom geometry);
`;

const identityOf = (names: readonly string[]): Record<string, string> => Object.fromEntries(names.map((name) => [name, name]));

const FINAL: TableLayout = {
  schema: "carto",
  table: "locality_mdm",
  columns: identityOf([...LOCALIDAD_FINAL_WRITTEN_COLUMNS, LOCALIDAD_COLUMN.ID]),
};

const SIN_MAPEO: TableLayout = {
  schema: "bdj_carto",
  table: "locality_mdm_sin_mapeo",
  columns: identityOf([
    ...LOCALIDAD_FINAL_WRITTEN_COLUMNS,
    LOCALIDAD_COLUMN.ID,
    LOCALIDAD_COLUMN.CODIGO_CNV,
    LOCALIDAD_COLUMN.FUENTE_GEOMETRIA,
    LOCALIDAD_COLUMN.GEOMETRY,
  ]),
};

const VIEW_FULL: TableLayout = {
  schema: "carto",
  table: "mv_localidad_mdm_con_geometria_full",
  columns: identityOf([LOCALIDAD_COLUMN.CODE, LOCALIDAD_COLUMN.GEOMETRY]),
};

const VIEW_NO_OFICIAL: TableLayout = {
  schema: "bdj_carto",
  table: "mv_localidad_mdm_con_geometria_no_oficial",
  columns: identityOf([LOCALIDAD_COLUMN.CODE, LOCALIDAD_COLUMN.GEOMETRY]),
};

const UNIDADES: TableLayout = {
  schema: "carto",
  table: "mv_territorial_unit_full",
  columns: identityOf([
    SOURCE_COLUMN.UT_ID,
    LOCALIDAD_COLUMN.UT_ISO_CODE,
    LOCALIDAD_COLUMN.TUT_NAME,
    LOCALIDAD_COLUMN.FT_NAME,
    LOCALIDAD_COLUMN.GEOMETRY,
  ]),
};

const CORREO: TableLayout = {
  schema: "bdj_carto",
  table: "correo_localidades_no_oficial",
  columns: identityOf(["id", LOCALIDAD_COLUMN.CODLOC_COR, LOCALIDAD_COLUMN.FUENTE, LOCALIDAD_COLUMN.THE_GEOM]),
};

type Row = Record<string, unknown>;

describe("unmapped SQL on PGlite (LM-16, LM-17)", () => {
  let database: PGlite;

  beforeAll(async () => {
    database = new PGlite();
    await database.exec(POSTGIS_STUBS_SQL);
    await database.exec(SINGLE_TABLES_SQL);
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    await database.close();
  }, SETUP_TIMEOUT_MS);

  beforeEach(async () => {
    await database.exec(`
      TRUNCATE carto.locality_mdm, carto.mv_localidad_mdm_con_geometria_full, bdj_carto.mv_localidad_mdm_con_geometria_no_oficial,
        bdj_carto.locality_mdm_sin_mapeo, carto.mv_territorial_unit_full, bdj_carto.correo_localidades_no_oficial;
    `);
  });

  it("should insert only the final codes in no view and not yet in sin mapeo, copying the columns and leaving cnv, source and geometry NULL", async () => {
    await database.exec(`
      INSERT INTO carto.locality_mdm (locality_mdm_id, code, name, iso_code, name_alias, system_acm, date_alta, date_update) VALUES
        (7, 'FINAL1', 'Uno', 'FI', 'UNO', '12', '2020-01-01', '2020-01-02'),
        (8, 'FINAL2', 'Dos', 'FI', 'DOS', NULL, '2020-01-01', '2020-01-02'),
        (9, 'FINAL3', 'Tres', 'FI', 'TRES', NULL, '2020-01-01', '2020-01-02');
      INSERT INTO carto.mv_localidad_mdm_con_geometria_full (code, geometry) VALUES ('FINAL2', 'G2');
      INSERT INTO bdj_carto.locality_mdm_sin_mapeo (code, name) VALUES ('FINAL3', 'Tres');
    `);

    const inserted = await database.query<Row>(buildInsertUnmappedSql(FINAL, SIN_MAPEO, [VIEW_FULL, VIEW_NO_OFICIAL]));
    const rows = await database.query<{ code: string; locality_mdm_id: number; system_acm: string; localidad_codigo_cnv: string | null; fuente_geometria: string | null; geometry: string | null }>(
      "SELECT code, locality_mdm_id, system_acm, localidad_codigo_cnv, fuente_geometria, geometry FROM bdj_carto.locality_mdm_sin_mapeo WHERE code = 'FINAL1'"
    );

    expect(Number(inserted.rows[0].inserted)).toBe(1);
    expect(rows.rows).toEqual([
      { code: "FINAL1", locality_mdm_id: 7, system_acm: "12", localidad_codigo_cnv: null, fuente_geometria: null, geometry: null },
    ]);
  });

  it("should fill geometry from INE first and from Correo only where INE did not, never overwriting an existing geometry, with the SRID as a parameter", async () => {
    await database.exec(`
      INSERT INTO bdj_carto.locality_mdm_sin_mapeo (locality_mdm_id, code, localidad_codigo_cnv, fuente_geometria, geometry) VALUES
        (1, 'KEEPA', 'C1', 'MANUAL', 'OLD'),
        (2, 'INEB1', 'I1', NULL, NULL),
        (3, 'BOTHE', 'I2', NULL, NULL),
        (4, 'CORC1', 'K1', NULL, NULL),
        (5, 'NOCNV', NULL, NULL, NULL);
      INSERT INTO carto.mv_territorial_unit_full (ut_iso_code, tut_name, ft_name, geometry) VALUES
        ('I1', 'LOCALIDAD CENSAL', 'INE-I1', 'INEGEO1'),
        ('I1', 'OTRA', 'NO-CENSAL', 'NOPE'),
        ('I2', 'LOCALIDAD CENSAL', 'INE-I2', 'INEGEO2'),
        ('C1', 'LOCALIDAD CENSAL', 'INE-C1', 'INEC1');
      INSERT INTO bdj_carto.correo_localidades_no_oficial (id, codloc_cor, fuente, the_geom) VALUES
        (1, 'I2', 'CORREO-I2', 'COR2'),
        (2, 'K1', 'CORREO-K1', 'CORGEO1');
    `);

    const fromIne = await database.query<{ updated: number }>(buildFillGeometrySql(SIN_MAPEO, ineGeometrySourceOf(UNIDADES), 32721));
    const fromCorreo = await database.query<{ updated: number }>(
      buildFillGeometrySql(SIN_MAPEO, correoGeometrySourceOf(CORREO), 32721)
    );
    const result = await database.query<{ code: string; geometry: string | null; fuente_geometria: string | null }>(
      "SELECT code, geometry, fuente_geometria FROM bdj_carto.locality_mdm_sin_mapeo ORDER BY code"
    );

    expect(Number(fromIne.rows[0].updated)).toBe(2);
    expect(Number(fromCorreo.rows[0].updated)).toBe(1);
    expect(result.rows).toEqual([
      { code: "BOTHE", geometry: "T32721:INEGEO2", fuente_geometria: "INE-I2" },
      { code: "CORC1", geometry: "T32721:CORGEO1", fuente_geometria: "CORREO-K1" },
      { code: "INEB1", geometry: "T32721:INEGEO1", fuente_geometria: "INE-I1" },
      { code: "KEEPA", geometry: "OLD", fuente_geometria: "MANUAL" },
      { code: "NOCNV", geometry: null, fuente_geometria: null },
    ]);
  });

  it("should pick the INE unit with the lower ft_name, then the lower ut_id, when several units match one cnv", async () => {
    await database.exec(`
      INSERT INTO bdj_carto.locality_mdm_sin_mapeo (locality_mdm_id, code, localidad_codigo_cnv, geometry) VALUES
        (1, 'PRIMA', 'P1', NULL),
        (2, 'TIEBR', 'T1', NULL);
      INSERT INTO carto.mv_territorial_unit_full (ut_id, ut_iso_code, tut_name, ft_name, geometry) VALUES
        (9, 'P1', 'LOCALIDAD CENSAL', 'ZETA', 'GEOZ'),
        (4, 'P1', 'LOCALIDAD CENSAL', 'ALFA', 'GEOA'),
        (8, 'T1', 'LOCALIDAD CENSAL', 'SAME', 'GEO8'),
        (2, 'T1', 'LOCALIDAD CENSAL', 'SAME', 'GEO2');
    `);

    await database.query(buildFillGeometrySql(SIN_MAPEO, ineGeometrySourceOf(UNIDADES), 32721));
    const result = await database.query<{ code: string; geometry: string; fuente_geometria: string }>(
      "SELECT code, geometry, fuente_geometria FROM bdj_carto.locality_mdm_sin_mapeo ORDER BY code"
    );

    expect(result.rows).toEqual([
      { code: "PRIMA", geometry: "T32721:GEOA", fuente_geometria: "ALFA" },
      { code: "TIEBR", geometry: "T32721:GEO2", fuente_geometria: "SAME" },
    ]);
  });

  it("should fill a NULL geometry from INE and keep the fuente already set on that row", async () => {
    await database.exec(`
      INSERT INTO bdj_carto.locality_mdm_sin_mapeo (locality_mdm_id, code, localidad_codigo_cnv, fuente_geometria, geometry) VALUES
        (6, 'FUENT', 'I1', 'MANUAL', NULL);
      INSERT INTO carto.mv_territorial_unit_full (ut_iso_code, tut_name, ft_name, geometry) VALUES
        ('I1', 'LOCALIDAD CENSAL', 'INE-I1', 'INEGEO1');
    `);

    const filled = await database.query<{ updated: number }>(buildFillGeometrySql(SIN_MAPEO, ineGeometrySourceOf(UNIDADES), 32721));
    const result = await database.query<Row>("SELECT code, geometry, fuente_geometria FROM bdj_carto.locality_mdm_sin_mapeo");

    expect(Number(filled.rows[0].updated)).toBe(1);
    expect(result.rows).toEqual([{ code: "FUENT", geometry: "T32721:INEGEO1", fuente_geometria: "MANUAL" }]);
  });

  it("should write a DELETE for the inserted codes and restore lines that put back the geometry the fill replaced", async () => {
    await database.exec(`
      INSERT INTO bdj_carto.locality_mdm_sin_mapeo (locality_mdm_id, code, localidad_codigo_cnv, geometry) VALUES (2, 'INEB1', 'I1', NULL);
      INSERT INTO carto.mv_territorial_unit_full (ut_iso_code, tut_name, ft_name, geometry) VALUES ('I1', 'LOCALIDAD CENSAL', 'INE-I1', 'INEGEO1');
    `);
    const restoreLines = await database.query<{ line: string }>(buildRevertRestoreLinesSql(SIN_MAPEO), [["INEB1"]]);
    const deleteLine = await database.query<{ line: string }>(buildRevertDeleteInsertedSql(SIN_MAPEO), [["NEW2", "NEW1"]]);

    await database.query(buildFillGeometrySql(SIN_MAPEO, ineGeometrySourceOf(UNIDADES), 32721));
    expect((await database.query<Row>("SELECT geometry FROM bdj_carto.locality_mdm_sin_mapeo")).rows[0].geometry).toBe("T32721:INEGEO1");
    for (const row of restoreLines.rows) await database.exec(row.line);

    expect(restoreLines.rows.map((row) => row.line)).toEqual([
      "UPDATE \"bdj_carto\".\"locality_mdm_sin_mapeo\" SET (\"geometry\", \"fuente_geometria\") = (NULL, NULL) WHERE \"code\" = 'INEB1';",
    ]);
    expect(deleteLine.rows[0].line).toBe(
      `DELETE FROM "bdj_carto"."locality_mdm_sin_mapeo" WHERE "code" IN ('NEW1', 'NEW2');`
    );
    expect((await database.query<Row>("SELECT geometry FROM bdj_carto.locality_mdm_sin_mapeo")).rows[0].geometry).toBeNull();
  });
});
