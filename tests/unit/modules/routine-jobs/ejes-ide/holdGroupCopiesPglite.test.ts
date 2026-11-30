import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildHoldGroupCopiesSql } from "@/modules/routine-jobs/jobs/ejes-ide/domain/removalPlanSql";

const SETUP_TIMEOUT_MS = 60_000;

/** The temp tables the hold reads: copies, split pieces and their plan, merge plan, and the existing sections of the run. */
const TEMP_TABLES_SQL = `
  CREATE TEMP TABLE ej_copy (copy_id bigint, ref text);
  CREATE TEMP TABLE ej_split (old_id bigint, new_ref text);
  CREATE TEMP TABLE ej_split_plan (old_id bigint, reason text);
  CREATE TEMP TABLE ej_merge_plan (new_ref text, reason text);
  CREATE TEMP TABLE ej_exist (id bigint, ref text);
`;

async function createDatabase(): Promise<PGlite> {
  const database = new PGlite();
  await database.exec(TEMP_TABLES_SQL);
  return database;
}

async function copiesLeftAfterHold(database: PGlite): Promise<string[]> {
  await database.exec(buildHoldGroupCopiesSql());
  const result = await database.query<{ ref: string }>("SELECT ref FROM ej_copy ORDER BY copy_id");
  return result.rows.map((row) => row.ref);
}

describe("buildHoldGroupCopiesSql", () => {
  it("should guard the held copies with a NOT EXISTS on the existing sections of the same reftramo", () => {
    const sql = buildHoldGroupCopiesSql();

    expect(sql).toMatch(/NOT EXISTS \(SELECT 1 FROM pg_temp\."ej_exist" AS e WHERE e\.ref = c\.ref\)/);
  });

  it("should group the split and merge conditions so the existence guard applies to both", () => {
    const sql = buildHoldGroupCopiesSql();

    expect(sql).toMatch(/\(c\.ref IN \(.*\) OR c\.ref IN \(.*\)\) AND NOT EXISTS/);
  });

  it("should delete only from the copies table", () => {
    expect(buildHoldGroupCopiesSql().startsWith('DELETE FROM pg_temp."ej_copy" AS c WHERE')).toBe(true);
  });

});

describe("buildHoldGroupCopiesSql against PostgreSQL", () => {
  let database: PGlite;

  beforeEach(async () => {
    database = await createDatabase();
  }, SETUP_TIMEOUT_MS);

  afterEach(async () => {
    await database.close();
  });

  it("should delete the copy of a held split piece that has no existing section", async () => {
    await database.exec("INSERT INTO ej_copy VALUES (1, 'P1'); INSERT INTO ej_split VALUES (7, 'P1'); INSERT INTO ej_split_plan VALUES (7, 'piece_unavailable');");

    expect(await copiesLeftAfterHold(database)).toEqual([]);
  });

  it("should keep the copy of a held split piece that already has an existing section, so it stays paired", async () => {
    await database.exec(
      "INSERT INTO ej_copy VALUES (1, 'P1'); INSERT INTO ej_split VALUES (7, 'P1'); INSERT INTO ej_split_plan VALUES (7, 'piece_unavailable'); INSERT INTO ej_exist VALUES (99, 'P1');"
    );

    expect(await copiesLeftAfterHold(database)).toEqual(["P1"]);
  });

  it("should delete the copy of a held merge reftramo that has no existing section", async () => {
    await database.exec("INSERT INTO ej_copy VALUES (1, 'M1'); INSERT INTO ej_merge_plan VALUES ('M1', 'not_removed');");

    expect(await copiesLeftAfterHold(database)).toEqual([]);
  });

  it("should keep the copy of a held merge reftramo that already has an existing section", async () => {
    await database.exec("INSERT INTO ej_copy VALUES (1, 'M1'); INSERT INTO ej_merge_plan VALUES ('M1', 'not_removed'); INSERT INTO ej_exist VALUES (5, 'M1');");

    expect(await copiesLeftAfterHold(database)).toEqual(["M1"]);
  });

  it("should keep the copies that are not held, whether or not they have an existing section", async () => {
    await database.exec(
      "INSERT INTO ej_copy VALUES (1, 'N1'), (2, 'N2'); INSERT INTO ej_split_plan VALUES (3, NULL); INSERT INTO ej_split VALUES (3, 'N1'); INSERT INTO ej_exist VALUES (8, 'N2');"
    );

    expect(await copiesLeftAfterHold(database)).toEqual(["N1", "N2"]);
  });

  it("should keep the existing-section copies of held refs and delete only the held refs without one", async () => {
    await database.exec(
      [
        "INSERT INTO ej_copy VALUES (1, 'A'), (2, 'B'), (3, 'C'), (4, 'D'), (5, 'E');",
        "INSERT INTO ej_split VALUES (1, 'A'), (2, 'B');",
        "INSERT INTO ej_split_plan VALUES (1, 'piece_changed'), (2, 'piece_unavailable');",
        "INSERT INTO ej_merge_plan VALUES ('C', 'not_removed'), ('D', 'not_removed'), ('E', NULL);",
        "INSERT INTO ej_exist VALUES (10, 'B'), (11, 'D');",
      ].join(" ")
    );

    expect(await copiesLeftAfterHold(database)).toEqual(["B", "D", "E"]);
  });

  it("should delete nothing when no split or merge is held", async () => {
    await database.exec("INSERT INTO ej_copy VALUES (1, 'X'), (2, 'Y'); INSERT INTO ej_split_plan VALUES (1, NULL); INSERT INTO ej_split VALUES (1, 'X');");

    expect(await copiesLeftAfterHold(database)).toEqual(["X", "Y"]);
  });

  it("should keep the copy of a piece shared by an applied split and delete the other piece of the held split", async () => {
    await database.exec(
      [
        "INSERT INTO ej_copy VALUES (1, 'P1'), (2, 'P2');",
        "INSERT INTO ej_split VALUES (7, 'P1'), (8, 'P1'), (8, 'P2');",
        "INSERT INTO ej_split_plan VALUES (7, NULL), (8, 'not_accepted');",
      ].join(" ")
    );

    expect(await copiesLeftAfterHold(database)).toEqual(["P1"]);
  });

});
