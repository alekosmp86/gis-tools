import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DbColumnMetadata } from "@/core/types/db";
import type { TableLayout } from "@/modules/routine-jobs/jobs/actualizar-padron/domain/layouts";
import {
  LOCALIDAD_COLUMN,
  LOCALIDAD_DATA_COLUMNS,
  LOCALIDAD_FINAL_WRITTEN_COLUMNS,
  LOCALIDAD_REVERT_COLUMNS,
  LOCALIDADES_MDM_STAGE,
} from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import { buildChangedRevertLinesSql } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/revertSql";
import { buildRevertDeleteInsertedSql } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/unmappedRevertSql";
import type { LocalidadRecord, LocalidadesMdmCatalogParams } from "@/modules/routine-jobs/jobs/localidades-mdm/types";
import type { LocalidadesResolved } from "@/modules/routine-jobs/jobs/localidades-mdm/services/resolveLayouts";
import { runLocalidadesTransaction } from "@/modules/routine-jobs/jobs/localidades-mdm/services/localidadesSteps";
import { createStepTimer } from "@/modules/routine-jobs/jobs/cargar-padrones/services/runSteps";
import type { RunSession } from "@/modules/routine-jobs/jobs/cargar-padrones/types";

type Row = Record<string, unknown>;

const tempRoot = vi.hoisted(() => ({ directory: "" }));

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, default: { ...actual, tmpdir: () => tempRoot.directory } };
});

const PASSWORD = "Loc-pw!7";
const SETUP_TIMEOUT_MS = 60_000;

const identityOf = (names: readonly string[]): Record<string, string> => Object.fromEntries(names.map((name) => [name, name]));

const column = (name: string, dataType: string): DbColumnMetadata => ({
  column_name: name,
  data_type: dataType,
  is_nullable: true,
  column_default: null,
});

const TABLES_SQL = `
  CREATE SCHEMA bdj_carto;
  CREATE SCHEMA carto;
  CREATE TABLE bdj_carto.antel_locality_mdm (
    code text, name text, iso_code text, name_alias text,
    system_acm text, system_code_acm text, system_tlk text, system_code_tlk text, system_tinco text, system_code_tinco text
  );
  CREATE TABLE carto.locality_mdm (
    locality_mdm_id serial PRIMARY KEY, code text UNIQUE NOT NULL, name text, iso_code text, name_alias text,
    system_acm text, system_code_acm text, system_tlk text, system_code_tlk text, system_tinco text, system_code_tinco text,
    date_alta date, date_update date, geometry text
  );
`;

const FINAL_SEED_SQL = `
  INSERT INTO carto.locality_mdm (code, name, iso_code, name_alias, date_alta, date_update) VALUES
    ('AAAAA', 'Alfa', 'AA', 'ALFA', '2020-01-01', '2020-01-01'),
    ('BBBBB', 'Beta', 'BB', 'BETA', '2020-01-01', '2020-01-01'),
    ('DDDDD', 'Delta', 'DD', 'DELTA', '2020-01-01', '2020-01-01');
  INSERT INTO bdj_carto.antel_locality_mdm (code, name) VALUES ('ZZZZZ', 'Antigua');
`;

const stagingLayout: TableLayout = {
  schema: "bdj_carto",
  table: "antel_locality_mdm",
  columns: identityOf(LOCALIDAD_DATA_COLUMNS),
};

const finalLayout = {
  schema: "carto",
  table: "locality_mdm",
  columns: identityOf([...LOCALIDAD_FINAL_WRITTEN_COLUMNS, LOCALIDAD_COLUMN.ID]),
  srid: 32721,
  idColumn: LOCALIDAD_COLUMN.ID,
  idSequence: null,
  identityColumns: [],
  catalog: [...LOCALIDAD_FINAL_WRITTEN_COLUMNS, LOCALIDAD_COLUMN.ID].map((name) => column(name, "text")),
};

const resolvedOf = (): LocalidadesResolved => ({
  staging: {
    layout: stagingLayout,
    catalog: LOCALIDAD_DATA_COLUMNS.map((name) => column(name, "text")),
  },
  final: finalLayout,
  limits: {},
  schemaBlockers: [],
});

const recordOf = (code: string, name: string, alias: string, systems: Partial<LocalidadRecord> = {}): LocalidadRecord => ({
  code,
  name,
  iso_code: code.slice(0, 2),
  name_alias: alias,
  system_acm: null,
  system_code_acm: null,
  system_tlk: null,
  system_code_tlk: null,
  system_tinco: null,
  system_code_tinco: null,
  ...systems,
});

/** Unchanged AAAAA, renamed BBBBB, new EEEEE; DDDDD is only in the final table, so it is kept. */
const INCOMING: LocalidadRecord[] = [
  recordOf("AAAAA", "Alfa", "ALFA"),
  recordOf("BBBBB", "Beta Nueva", "BETA NUEVA"),
  recordOf("EEEEE", "Echo", "ECHO"),
];

const paramsOf = (dryRun: boolean): LocalidadesMdmCatalogParams => ({
  config: { host: "h", port: "5432", db_name: "d", user: "u", password: PASSWORD, schema_name: "", table_name: "" },
  stage: LOCALIDADES_MDM_STAGE.CATALOG,
  tables: {
    "localidades-mdm-staging": { schema: "bdj_carto", table: "antel_locality_mdm" },
    "localidades-mdm-final": { schema: "carto", table: "locality_mdm" },
  },
  catalog: { fileName: "LocalityCatalog-test.xlsx", rows: [] },
  mapping: { fileName: "LocalityMapping-test.xlsx", rows: [] },
  dryRun,
  confirm: !dryRun,
});

const sessionOn = (database: PGlite, log: string[]): RunSession => ({
  async query(sql: string, values?: unknown[]) {
    log.push(sql);
    const result = await database.query(sql, values);
    return { rows: result.rows as Row[] };
  },
  async close() {},
});

const timer = () => createStepTimer({ now: () => 0, total: 10 });

const codesOf = async (database: PGlite, table: string): Promise<string[]> =>
  (await database.query<{ code: string }>(`SELECT code FROM ${table} ORDER BY code`)).rows.map((row) => row.code);

describe("runLocalidadesTransaction on PGlite (LM-12)", () => {
  let database: PGlite;
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), "gis-localidades-"));
    tempRoot.directory = directory;
    database = new PGlite();
    await database.exec(TABLES_SQL);
    await database.exec(FINAL_SEED_SQL);
  }, SETUP_TIMEOUT_MS);

  afterEach(async () => {
    await database.close();
    await rm(directory, { recursive: true, force: true });
  }, SETUP_TIMEOUT_MS);

  it("should replace staging, insert the new code, update only the renamed one with today's date_update and keep date_alta", async () => {
    const log: string[] = [];

    const outcome = await runLocalidadesTransaction(sessionOn(database, log), {
      params: paramsOf(false),
      resolved: resolvedOf(),
      records: INCOMING,
      timer: timer(),
    });

    const today = (await database.query<{ today: string }>("SELECT CURRENT_DATE::text AS today")).rows[0].today;
    const final = await database.query<{ code: string; name: string; date_alta: string; date_update: string }>(
      "SELECT code, name, date_alta::text AS date_alta, date_update::text AS date_update FROM carto.locality_mdm ORDER BY code"
    );
    expect(outcome.targetModified).toBe(true);
    expect(outcome.stagingInserted).toBe(3);
    expect(outcome.inserted).toBe(1);
    expect(outcome.updated).toBe(1);
    expect(log.some((sql) => /TRUNCATE/i.test(sql))).toBe(false);
    expect(await codesOf(database, "bdj_carto.antel_locality_mdm")).toEqual(["AAAAA", "BBBBB", "EEEEE"]);
    expect(final.rows).toEqual([
      { code: "AAAAA", name: "Alfa", date_alta: "2020-01-01", date_update: "2020-01-01" },
      { code: "BBBBB", name: "Beta Nueva", date_alta: "2020-01-01", date_update: today },
      { code: "DDDDD", name: "Delta", date_alta: "2020-01-01", date_update: "2020-01-01" },
      { code: "EEEEE", name: "Echo", date_alta: today, date_update: today },
    ]);
    expect(log[log.length - 1]).toBe("COMMIT");
  });

  it("should roll back the staging replacement and leave the final table unchanged when the staging count differs", async () => {
    await database.exec(`
      CREATE FUNCTION bdj_carto.skip_eeeee() RETURNS trigger AS $$ BEGIN IF NEW.code = 'EEEEE' THEN RETURN NULL; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER skip_eeeee BEFORE INSERT ON bdj_carto.antel_locality_mdm FOR EACH ROW EXECUTE FUNCTION bdj_carto.skip_eeeee();
    `);
    const log: string[] = [];

    await expect(
      runLocalidadesTransaction(sessionOn(database, log), {
        params: paramsOf(false),
        resolved: resolvedOf(),
        records: INCOMING,
        timer: timer(),
      })
    ).rejects.toThrow(/no coinciden con el análisis/);

    expect(log).toContain("ROLLBACK");
    expect(log).not.toContain("COMMIT");
    expect(await codesOf(database, "bdj_carto.antel_locality_mdm")).toEqual(["ZZZZZ"]);
    expect(await codesOf(database, "carto.locality_mdm")).toEqual(["AAAAA", "BBBBB", "DDDDD"]);
    expect((await database.query<{ name: string }>("SELECT name FROM carto.locality_mdm WHERE code = 'BBBBB'")).rows[0].name).toBe("Beta");
  });

  describe("final revert SQL (LM-11)", () => {
    it("should restore a changed row to its previous values and delete an inserted code when the revert lines run", async () => {
      const restore = await database.query<{ line: string }>(buildChangedRevertLinesSql(finalLayout, LOCALIDAD_REVERT_COLUMNS), [["BBBBB"]]);
      const remove = await database.query<{ line: string }>(buildRevertDeleteInsertedSql(finalLayout), [["EEEEE"]]);
      await database.exec(`
        UPDATE carto.locality_mdm SET name = 'Beta Nueva', name_alias = 'BETA NUEVA', date_update = CURRENT_DATE WHERE code = 'BBBBB';
        INSERT INTO carto.locality_mdm (code, name, iso_code, name_alias, date_alta, date_update)
          VALUES ('EEEEE', 'Echo', 'EE', 'ECHO', CURRENT_DATE, CURRENT_DATE);
      `);

      for (const row of restore.rows) await database.exec(row.line);
      await database.exec(remove.rows[0].line);

      const restored = await database.query<{ name: string; date_update: string }>(
        "SELECT name, date_update::text AS date_update FROM carto.locality_mdm WHERE code = 'BBBBB'"
      );
      expect(restore.rows).toHaveLength(1);
      expect(restore.rows[0].line).toMatch(/^UPDATE "carto"\."locality_mdm" SET \(/);
      expect(remove.rows[0].line).toBe(`DELETE FROM "carto"."locality_mdm" WHERE "code" IN ('EEEEE');`);
      expect(restored.rows).toEqual([{ name: "Beta", date_update: "2020-01-01" }]);
      expect(await codesOf(database, "carto.locality_mdm")).toEqual(["AAAAA", "BBBBB", "DDDDD"]);
    });
  });
});
