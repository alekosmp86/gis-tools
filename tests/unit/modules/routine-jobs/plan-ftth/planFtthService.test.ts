import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runPlanFtth } from "@/modules/routine-jobs/jobs/plan-ftth/services/runPlanFtth";
import type { RunDeps, RunSession } from "@/modules/routine-jobs/jobs/cargar-padrones/types";
import type { PlanFtthParams } from "@/modules/routine-jobs/jobs/plan-ftth/types";
import { PLAN_FTTH_SRID } from "@/modules/routine-jobs/jobs/plan-ftth/constants";
import { kmlOf, placemarkOf, POINT } from "./planFtthFixtures";

type Row = Record<string, unknown>;

const tempRoot = vi.hoisted(() => ({ directory: "" }));

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, default: { ...actual, tmpdir: () => tempRoot.directory } };
});

const PASSWORD = "PlanFtth-pw!5";
const TABLE = "public.planftth2026";
const HOOK_TIMEOUT_MS = 60_000;

/* PostGIS is not needed: geometry is a text domain and the spatial functions the plan SQL calls are identity stubs. */
const POSTGIS_STUBS_SQL = `
  CREATE DOMAIN geometry AS text;
  CREATE FUNCTION ST_GeomFromGeoJSON(text) RETURNS geometry AS $$ SELECT $1::geometry $$ LANGUAGE sql;
  CREATE FUNCTION ST_SetSRID(geometry, integer) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_Transform(geometry, integer) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_IsValid(geometry) RETURNS boolean AS $$ SELECT true $$ LANGUAGE sql;
  CREATE FUNCTION ST_IsValidReason(geometry) RETURNS text AS $$ SELECT 'Valid Geometry' $$ LANGUAGE sql;
`;

const TABLE_SQL = `
  CREATE TABLE ${TABLE} (
    id serial PRIMARY KEY,
    conca varchar(30), edificio varchar(10), cable varchar(3), cd_zona varchar(20),
    plan varchar(10), fuente_geom varchar(100), geom geometry, fecha_actualizacion date DEFAULT now()
  );
  INSERT INTO ${TABLE} (conca, edificio, cable, cd_zona, plan, geom)
    VALUES ('OLD1|C0|Z', 'OLD1', 'C0', 'Z', '2025', 'G-OLD1'), ('OLD2|C0|Z', 'OLD2', 'C0', 'Z', '2025', 'G-OLD2');
`;

const OLD_CONCAS = ["OLD1|C0|Z", "OLD2|C0|Z"];
const NEW_CONCAS = ["EDF1|C01|ZONA-1", "EDF2|C02|ZONA-2"];

const newKml = kmlOf(placemarkOf("EDF1|C01|ZONA-1"), placemarkOf("EDF2|C02|ZONA-2"));

const TYPED_GEOM_DATA_TYPE = `geometry(Geometry,${PLAN_FTTH_SRID})`;

const typedCatalogRow = (row: Row): Row =>
  row.column_name === "geom" ? { ...row, data_type: TYPED_GEOM_DATA_TYPE } : row;

const sessionOn = (database: PGlite, log: string[]): RunSession => ({
  async query(sql: string, values?: unknown[]) {
    log.push(sql);
    const result = await database.query(sql, values);
    const isCatalogColumns = sql.includes("format_type(a.atttypid");
    return { rows: (result.rows as Row[]).map((row) => (isCatalogColumns ? typedCatalogRow(row) : row)) };
  },
  async close() {},
});

const paramsOf = (overrides: Partial<PlanFtthParams> = {}): PlanFtthParams => ({
  config: { host: "h", port: "5432", db_name: "d", user: "u", password: PASSWORD, schema_name: "", table_name: "" },
  kml: newKml,
  year: "2026",
  schema: "public",
  dryRun: false,
  confirm: true,
  ...overrides,
});

const concasOf = async (database: PGlite): Promise<string[]> =>
  (await database.query<{ conca: string }>(`SELECT conca FROM ${TABLE} ORDER BY conca`)).rows.map((row) => row.conca);

describe("plan-ftth run service on PGlite", () => {
  let database: PGlite;
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), "gis-plan-ftth-"));
    tempRoot.directory = directory;
    database = new PGlite();
    await database.exec(POSTGIS_STUBS_SQL);
    await database.exec(TABLE_SQL);
  }, HOOK_TIMEOUT_MS);

  afterEach(async () => {
    await database.close();
    await rm(directory, { recursive: true, force: true });
  }, HOOK_TIMEOUT_MS);

  const depsOn = (log: string[]): RunDeps => ({
    openSession: async () => sessionOn(database, log),
    now: () => 0,
  });

  it("should analyze without changing the table when dryRun rolls the transaction back", async () => {
    const log: string[] = [];

    const result = await runPlanFtth(paramsOf({ dryRun: true, confirm: false }), depsOn(log));

    expect(result.targetModified).toBe(false);
    expect(result.rowsBefore).toBe(2);
    expect(result.inserted).toBe(2);
    expect(result.blockers).toEqual([]);
    expect(log).toContain("ROLLBACK");
    expect(await concasOf(database)).toEqual([...OLD_CONCAS].sort());
  }, HOOK_TIMEOUT_MS);

  it("should replace the table rows and write a revert backup on a real run", async () => {
    const log: string[] = [];

    const result = await runPlanFtth(paramsOf(), depsOn(log));

    expect(result.targetModified).toBe(true);
    expect(result.inserted).toBe(2);
    expect(result.backup?.rows).toBe(2);
    expect(log).toContain("COMMIT");
    expect(await concasOf(database)).toEqual([...NEW_CONCAS].sort());
  }, HOOK_TIMEOUT_MS);

  it("should reject a Point placemark and write nothing to the table", async () => {
    const log: string[] = [];
    const kml = kmlOf(placemarkOf("EDF1|C01|ZONA-1"), placemarkOf("EDF9|C09|ZONA-9", POINT));

    await expect(runPlanFtth(paramsOf({ kml }), depsOn(log))).rejects.toThrow(/solo se admite Polygon/);

    expect(log.some((sql) => /^(BEGIN|DELETE|INSERT)/.test(sql))).toBe(false);
    expect(await concasOf(database)).toEqual([...OLD_CONCAS].sort());
  }, HOOK_TIMEOUT_MS);
});
