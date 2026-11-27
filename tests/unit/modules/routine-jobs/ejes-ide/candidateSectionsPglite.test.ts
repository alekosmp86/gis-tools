import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { candidateSectionsSql } from "@/modules/routine-jobs/jobs/ejes-ide/domain/geometryMap";
import { ACCESS_POINT_COLUMN, EJES_STAGING_COLUMN, ROAD_SECTION_COLUMN } from "@/modules/routine-jobs/jobs/ejes-ide/constants";
import type { TableLayout } from "@/modules/routine-jobs/jobs/actualizar-padron/domain/layouts";

const SETUP_TIMEOUT_MS = 60_000;
const OLD_REF = "900";
const RADIUS_M = 30;

/**
 * No PostGIS: a geometry is the text "a:b", one line of a street. The length is b - a; two lines are within d when the gap between
 * them is at most d; the Hausdorff distance of two lines is the larger difference of their ends.
 */
const GEOMETRY_STUBS_SQL = `
  CREATE DOMAIN geometry AS text;
  CREATE FUNCTION iv_a(geometry) RETURNS float8 AS $$ SELECT split_part($1::text, ':', 1)::float8 $$ LANGUAGE sql;
  CREATE FUNCTION iv_b(geometry) RETURNS float8 AS $$ SELECT split_part($1::text, ':', 2)::float8 $$ LANGUAGE sql;
  CREATE FUNCTION ST_IsEmpty(geometry) RETURNS boolean AS $$ SELECT $1::text = '' $$ LANGUAGE sql;
  CREATE FUNCTION ST_IsValid(geometry) RETURNS boolean AS $$ SELECT true $$ LANGUAGE sql;
  CREATE FUNCTION ST_SetSRID(geometry, integer) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_Length(geometry) RETURNS float8 AS $$ SELECT iv_b($1) - iv_a($1) $$ LANGUAGE sql;
  CREATE FUNCTION ST_AsEWKB(geometry) RETURNS bytea AS $$ SELECT convert_to($1::text, 'UTF8') $$ LANGUAGE sql;
  CREATE FUNCTION ST_Distance(geometry, geometry) RETURNS float8
    AS $$ SELECT greatest(0, greatest(iv_a($1), iv_a($2)) - least(iv_b($1), iv_b($2))) $$ LANGUAGE sql STRICT;
  CREATE FUNCTION ST_DWithin(geometry, geometry, float8) RETURNS boolean
    AS $$ SELECT greatest(iv_a($1), iv_a($2)) - least(iv_b($1), iv_b($2)) <= $3 $$ LANGUAGE sql STRICT;
  CREATE FUNCTION ST_HausdorffDistance(geometry, geometry) RETURNS float8
    AS $$ SELECT greatest(abs(iv_a($1) - iv_a($2)), abs(iv_b($1) - iv_b($2))) $$ LANGUAGE sql STRICT;
  CREATE FUNCTION ST_Intersects(geometry, geometry) RETURNS boolean
    AS $$ SELECT greatest(iv_a($1), iv_a($2)) <= least(iv_b($1), iv_b($2)) $$ LANGUAGE sql STRICT;
  CREATE FUNCTION ST_Intersection(geometry, geometry) RETURNS geometry AS $$
    SELECT CASE WHEN ST_Intersects($1, $2)
      THEN (greatest(iv_a($1), iv_a($2))::text || ':' || least(iv_b($1), iv_b($2))::text)::geometry ELSE '0:0'::geometry END
  $$ LANGUAGE sql STRICT;
  CREATE FUNCTION ST_Buffer(geometry, float8) RETURNS geometry AS $$ SELECT ((iv_a($1) - $2)::text || ':' || (iv_b($1) + $2)::text)::geometry $$ LANGUAGE sql STRICT;
  CREATE FUNCTION ST_Expand(geometry, float8) RETURNS geometry AS $$ SELECT ((iv_a($1) - $2)::text || ':' || (iv_b($1) + $2)::text)::geometry $$ LANGUAGE sql STRICT;
  CREATE FUNCTION geometry_overlaps(geometry, geometry) RETURNS boolean AS $$ SELECT ST_Intersects($1, $2) $$ LANGUAGE sql STRICT;
  CREATE OPERATOR && (LEFTARG = geometry, RIGHTARG = geometry, PROCEDURE = geometry_overlaps);
  CREATE FUNCTION ST_SimplifyPreserveTopology(geometry, float8) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_Transform(geometry, integer) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_AsGeoJSON(geometry) RETURNS text AS $$ SELECT json_build_object('interval', $1::text)::text $$ LANGUAGE sql;
`;

const SCHEMA_SQL = `
  CREATE SCHEMA bdj_carto;
  CREATE SCHEMA carto;
  CREATE TABLE bdj_carto.ide_ejes_tramos (tramo_id text, via_id text, via_nombre text, localidad text, depto text, geom geometry);
  CREATE TABLE carto.road_section (id serial PRIMARY KEY, reftramo_ideuy integer, id_circulation_way integer, geometry geometry);
  CREATE TABLE carto.access_point (id serial PRIMARY KEY, id_road_section varchar, id_circulation_way integer);
`;

const identityOf = (columns: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.values(columns).map((column) => [column, column]));

const STAGING: TableLayout = { schema: "bdj_carto", table: "ide_ejes_tramos", columns: identityOf(EJES_STAGING_COLUMN) };
const ROAD_SECTION: TableLayout = { schema: "carto", table: "road_section", columns: identityOf(ROAD_SECTION_COLUMN) };
const ACCESS_POINT: TableLayout = { schema: "carto", table: "access_point", columns: identityOf(ACCESS_POINT_COLUMN) };
const CANDIDATES_SQL = candidateSectionsSql(STAGING, ROAD_SECTION, ACCESS_POINT, false);

async function createDatabase(): Promise<PGlite> {
  const database = new PGlite();
  await database.exec(GEOMETRY_STUBS_SQL);
  await database.exec(SCHEMA_SQL);
  return database;
}

async function insertCartoSection(database: PGlite, reference: number, street: number, geometry: string): Promise<void> {
  await database.query("INSERT INTO carto.road_section (reftramo_ideuy, id_circulation_way, geometry) VALUES ($1, $2, $3)", [
    reference,
    street,
    geometry,
  ]);
}

async function insertStagingRow(database: PGlite, reference: string, street: string, geometry: string): Promise<void> {
  await database.query(
    "INSERT INTO bdj_carto.ide_ejes_tramos (tramo_id, via_id, via_nombre, localidad, depto, geom) VALUES ($1, $2, 'CALLE', 'TRINIDAD', 'FLORES', $3)",
    [reference, street, geometry]
  );
}

async function insertAccessPoint(database: PGlite, reference: string, street: number): Promise<void> {
  await database.query("INSERT INTO carto.access_point (id_road_section, id_circulation_way) VALUES ($1, $2)", [reference, street]);
}

async function candidateRefsOf(database: PGlite, oldRef: string = OLD_REF): Promise<string[]> {
  const result = await database.query<{ ref: string }>(CANDIDATES_SQL, [oldRef, RADIUS_M]);
  return result.rows.map((row) => row.ref);
}

describe("ejes-ide manual split candidates against PostgreSQL (candidateSectionsSql)", () => {
  let database: PGlite;

  beforeEach(async () => {
    database = await createDatabase();
  }, SETUP_TIMEOUT_MS);

  afterEach(async () => {
    await database.close();
  });

  it("should return a new section near the old one that carto does not hold, when it has one geometry", async () => {
    await insertCartoSection(database, 900, 10, "0:10");
    await insertStagingRow(database, "901", "10", "5:12");

    const refs = await candidateRefsOf(database);

    expect(refs).toEqual(["901"]);
  });

  it("should hide a reference whose kept rows have different geometries, while a single-geometry neighbour stays", async () => {
    await insertCartoSection(database, 900, 10, "0:10");
    await insertStagingRow(database, "902", "10", "5:12");
    await insertStagingRow(database, "902", "10", "5:13");
    await insertStagingRow(database, "903", "10", "5:12");

    const refs = await candidateRefsOf(database);

    expect(refs).toEqual(["903"]);
  });

  it("should hide a new section that is a renumber partner of a removed carto section, when they are within 1 m and Hausdorff is below 0.5", async () => {
    await insertCartoSection(database, 900, 10, "0:10");
    await insertCartoSection(database, 700, 10, "5.2:12.2");
    await insertStagingRow(database, "701", "10", "5:12");

    const refs = await candidateRefsOf(database);

    expect(refs).toEqual([]);
  });

  it("should return a new section when its same-street carto section is within 1 m but has a Hausdorff distance of 0.5 or more", async () => {
    await insertCartoSection(database, 961003, 10, "0:10");
    await insertStagingRow(database, "1041119", "10", "10.5:12");

    const refs = await candidateRefsOf(database, "961003");

    expect(refs).toEqual(["1041119"]);
  });

  it("should return a new section whose renumber-looking carto partner is still in staging", async () => {
    await insertCartoSection(database, 900, 10, "0:10");
    await insertCartoSection(database, 800, 10, "5:12");
    await insertStagingRow(database, "800", "10", "5:12");
    await insertStagingRow(database, "801", "10", "5:12");

    const refs = await candidateRefsOf(database);

    expect(refs).toEqual(["801"]);
  });

  it("should return a new section when its only renumber-looking carto partner has zero length", async () => {
    await insertCartoSection(database, 900, 10, "0:10");
    await insertCartoSection(database, 600, 10, "10:10");
    await insertStagingRow(database, "601", "10", "10:10.4");
    await insertAccessPoint(database, "601", 10);

    const refs = await candidateRefsOf(database);

    expect(refs).toEqual(["601"]);
  });
});
