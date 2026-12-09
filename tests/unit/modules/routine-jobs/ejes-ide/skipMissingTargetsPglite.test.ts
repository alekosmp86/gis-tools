import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSkipMissingTargetsSql } from "@/modules/routine-jobs/jobs/ejes-ide/domain/removalPlanSql";
import { buildDropInvalidChoicesSql } from "@/modules/routine-jobs/jobs/ejes-ide/domain/acceptedSql";

const SETUP_TIMEOUT_MS = 60_000;

const SKIP_TEMP_TABLES_SQL = `
  CREATE TEMP TABLE ej_missing_target (src text, old_ref text, new_ref text);
  CREATE TEMP TABLE ej_split_plan (old_ref text, reason text);
  CREATE TEMP TABLE ej_merge_plan (new_ref text, reason text);
  CREATE TEMP TABLE ej_plain_plan (ref text, new_ref text, kind text, reason text);
  CREATE TEMP TABLE ej_renum (old_id bigint, old_ref text, new_ref text, points bigint);
  CREATE TEMP TABLE ej_held (old_id bigint, old_ref text, new_ref text, idcalle text, points bigint, reason text);
`;

const DROP_TEMP_TABLES_SQL = `
  CREATE TEMP TABLE ej_acc_choice (old_ref text, point_id text, new_ref text);
  CREATE TEMP TABLE ej_split_pts (old_ref text, point_id bigint, reason text);
  CREATE TEMP TABLE ej_split (old_ref text, new_ref text);
  CREATE TEMP TABLE ej_split_cand (old_ref text, point_id bigint, new_ref text);
`;

async function createSkipDatabase(): Promise<PGlite> {
  const database = new PGlite();
  await database.exec(SKIP_TEMP_TABLES_SQL);
  return database;
}

async function createDropDatabase(): Promise<PGlite> {
  const database = new PGlite();
  await database.exec(DROP_TEMP_TABLES_SQL);
  return database;
}

async function runSkipMissingTargets(database: PGlite): Promise<void> {
  for (const statement of buildSkipMissingTargetsSql()) {
    await database.exec(statement);
  }
}

async function splitReasons(database: PGlite): Promise<Record<string, string | null>> {
  const result = await database.query<{ old_ref: string; reason: string | null }>(
    "SELECT old_ref, reason FROM ej_split_plan ORDER BY old_ref"
  );
  return Object.fromEntries(result.rows.map((row) => [row.old_ref, row.reason]));
}

async function mergeReasons(database: PGlite): Promise<Record<string, string | null>> {
  const result = await database.query<{ new_ref: string; reason: string | null }>(
    "SELECT new_ref, reason FROM ej_merge_plan ORDER BY new_ref"
  );
  return Object.fromEntries(result.rows.map((row) => [row.new_ref, row.reason]));
}

async function plainReasons(database: PGlite): Promise<Array<{ ref: string; kind: string; reason: string | null }>> {
  const result = await database.query<{ ref: string; kind: string; reason: string | null }>(
    "SELECT ref, kind, reason FROM ej_plain_plan ORDER BY ref"
  );
  return result.rows;
}

async function renumberRows(database: PGlite): Promise<Array<{ old_id: string; old_ref: string; new_ref: string; points: string }>> {
  const result = await database.query<{ old_id: string; old_ref: string; new_ref: string; points: string }>(
    "SELECT old_id::text AS old_id, old_ref, new_ref, points::text AS points FROM ej_renum ORDER BY old_id"
  );
  return result.rows;
}

async function heldRows(
  database: PGlite
): Promise<Array<{ old_id: string; old_ref: string; new_ref: string; idcalle: string | null; points: string; reason: string }>> {
  const result = await database.query<{
    old_id: string;
    old_ref: string;
    new_ref: string;
    idcalle: string | null;
    points: string;
    reason: string;
  }>("SELECT old_id::text AS old_id, old_ref, new_ref, idcalle, points::text AS points, reason FROM ej_held ORDER BY old_id");
  return result.rows;
}

async function remainingChoices(database: PGlite): Promise<string[]> {
  await database.exec(buildDropInvalidChoicesSql());
  const result = await database.query<{ old_ref: string; point_id: string; new_ref: string }>(
    "SELECT old_ref, point_id, new_ref FROM ej_acc_choice ORDER BY old_ref, point_id, new_ref"
  );
  return result.rows.map((row) => `${row.old_ref}|${row.point_id}|${row.new_ref}`);
}

describe("buildSkipMissingTargetsSql", () => {
  it("should return an INSERT, a DELETE, then three UPDATE statements, in that order, when called", () => {
    const statements = buildSkipMissingTargetsSql();

    expect(statements).toHaveLength(5);
    expect(statements[0].startsWith("INSERT INTO ")).toBe(true);
    expect(statements[1].startsWith("DELETE FROM ")).toBe(true);
    expect(statements.slice(2).every((statement) => statement.startsWith("UPDATE "))).toBe(true);
  });
});

describe("buildSkipMissingTargetsSql against PostgreSQL", () => {
  let database: PGlite;

  beforeEach(async () => {
    database = await createSkipDatabase();
  }, SETUP_TIMEOUT_MS);

  afterEach(async () => {
    await database.close();
  });

  it("should skip the split plan whose old reftramo has a missing split target", async () => {
    await database.exec("INSERT INTO ej_split_plan VALUES ('A', NULL); INSERT INTO ej_missing_target VALUES ('split', 'A', 'X');");

    await runSkipMissingTargets(database);

    expect(await splitReasons(database)).toEqual({ A: "move_target_missing" });
  });

  it("should skip the merge plan whose new reftramo has a missing move target", async () => {
    await database.exec("INSERT INTO ej_merge_plan VALUES ('M1', NULL); INSERT INTO ej_missing_target VALUES ('move', 'O1', 'M1');");

    await runSkipMissingTargets(database);

    expect(await mergeReasons(database)).toEqual({ M1: "move_target_missing" });
  });

  it("should skip the twin plan whose loser and winner match a missing move target", async () => {
    await database.exec("INSERT INTO ej_plain_plan VALUES ('T1', 'W1', 'twin', NULL); INSERT INTO ej_missing_target VALUES ('move', 'T1', 'W1');");

    await runSkipMissingTargets(database);

    expect(await plainReasons(database)).toEqual([{ ref: "T1", kind: "twin", reason: "move_target_missing" }]);
  });

  it("should keep the reason of a split plan that is already held", async () => {
    await database.exec("INSERT INTO ej_split_plan VALUES ('A', 'not_accepted'); INSERT INTO ej_missing_target VALUES ('split', 'A', 'X');");

    await runSkipMissingTargets(database);

    expect(await splitReasons(database)).toEqual({ A: "not_accepted" });
  });

  it("should keep the reason of a merge plan that is already held", async () => {
    await database.exec("INSERT INTO ej_merge_plan VALUES ('M1', 'shared_piece'); INSERT INTO ej_missing_target VALUES ('move', 'O1', 'M1');");

    await runSkipMissingTargets(database);

    expect(await mergeReasons(database)).toEqual({ M1: "shared_piece" });
  });

  it("should keep the reason of a twin plan that is already held", async () => {
    await database.exec("INSERT INTO ej_plain_plan VALUES ('T1', 'W1', 'twin', 'not_accepted'); INSERT INTO ej_missing_target VALUES ('move', 'T1', 'W1');");

    await runSkipMissingTargets(database);

    expect(await plainReasons(database)).toEqual([{ ref: "T1", kind: "twin", reason: "not_accepted" }]);
  });

  it("should leave a split plan unchanged when its missing target comes from a move, not a split", async () => {
    await database.exec("INSERT INTO ej_split_plan VALUES ('A', NULL); INSERT INTO ej_missing_target VALUES ('move', 'A', 'X');");

    await runSkipMissingTargets(database);

    expect(await splitReasons(database)).toEqual({ A: null });
  });

  it("should leave a merge plan unchanged when its missing target comes from a split, not a move", async () => {
    await database.exec("INSERT INTO ej_merge_plan VALUES ('M1', NULL); INSERT INTO ej_missing_target VALUES ('split', 'O1', 'M1');");

    await runSkipMissingTargets(database);

    expect(await mergeReasons(database)).toEqual({ M1: null });
  });

  it("should leave a twin plan unchanged when the missing target names a different winner", async () => {
    await database.exec("INSERT INTO ej_plain_plan VALUES ('T1', 'W1', 'twin', NULL); INSERT INTO ej_missing_target VALUES ('move', 'T1', 'W2');");

    await runSkipMissingTargets(database);

    expect(await plainReasons(database)).toEqual([{ ref: "T1", kind: "twin", reason: null }]);
  });

  it("should never skip a plain removal, even when its reftramo is a missing move target", async () => {
    await database.exec("INSERT INTO ej_plain_plan VALUES ('R1', NULL, 'removal', NULL); INSERT INTO ej_missing_target VALUES ('move', 'R1', NULL);");

    await runSkipMissingTargets(database);

    expect(await plainReasons(database)).toEqual([{ ref: "R1", kind: "removal", reason: null }]);
  });

  it("should never skip a plain removal whose reftramo and new reftramo match a missing move target", async () => {
    await database.exec("INSERT INTO ej_plain_plan VALUES ('R1', 'W1', 'removal', NULL); INSERT INTO ej_missing_target VALUES ('move', 'R1', 'W1');");

    await runSkipMissingTargets(database);

    expect(await plainReasons(database)).toEqual([{ ref: "R1", kind: "removal", reason: null }]);
  });

  it("should skip only the unheld rows that have a missing target and leave the rest untouched", async () => {
    await database.exec(
      [
        "INSERT INTO ej_split_plan VALUES ('A', NULL), ('B', NULL), ('C', 'not_accepted');",
        "INSERT INTO ej_merge_plan VALUES ('M1', NULL), ('M2', NULL);",
        "INSERT INTO ej_plain_plan VALUES ('T1', 'W1', 'twin', NULL), ('T2', 'W2', 'twin', NULL), ('R2', NULL, 'removal', NULL);",
        "INSERT INTO ej_missing_target VALUES ('split', 'A', 'X'), ('split', 'C', 'X'), ('move', 'M1', 'M1'), ('move', 'T1', 'W1');",
      ].join(" ")
    );

    await runSkipMissingTargets(database);

    expect(await splitReasons(database)).toEqual({ A: "move_target_missing", B: null, C: "not_accepted" });
    expect(await mergeReasons(database)).toEqual({ M1: "move_target_missing", M2: null });
    expect(await plainReasons(database)).toEqual([
      { ref: "R2", kind: "removal", reason: null },
      { ref: "T1", kind: "twin", reason: "move_target_missing" },
      { ref: "T2", kind: "twin", reason: null },
    ]);
  });

  it("should change nothing when there are no missing targets", async () => {
    await database.exec("INSERT INTO ej_split_plan VALUES ('A', NULL); INSERT INTO ej_merge_plan VALUES ('M1', NULL); INSERT INTO ej_plain_plan VALUES ('T1', 'W1', 'twin', NULL);");

    await runSkipMissingTargets(database);

    expect(await splitReasons(database)).toEqual({ A: null });
    expect(await mergeReasons(database)).toEqual({ M1: null });
    expect(await plainReasons(database)).toEqual([{ ref: "T1", kind: "twin", reason: null }]);
  });

  it("should change nothing when all plans are empty", async () => {
    await database.exec("INSERT INTO ej_missing_target VALUES ('split', 'A', 'X'), ('move', 'M1', 'M1');");

    await runSkipMissingTargets(database);

    expect(await splitReasons(database)).toEqual({});
    expect(await mergeReasons(database)).toEqual({});
    expect(await plainReasons(database)).toEqual([]);
  });

  it("should move a renumber row whose move target is missing into ej_held and remove it from ej_renum", async () => {
    await database.exec("INSERT INTO ej_renum VALUES (1, 'O1', 'N1', 7); INSERT INTO ej_missing_target VALUES ('move', 'O1', 'N1');");

    await runSkipMissingTargets(database);

    expect(await heldRows(database)).toEqual([
      { old_id: "1", old_ref: "O1", new_ref: "N1", idcalle: null, points: "7", reason: "move_target_missing" },
    ]);
    expect(await renumberRows(database)).toEqual([]);
  });

  it("should keep a renumber row with a different new_ref in ej_renum and not hold it", async () => {
    await database.exec("INSERT INTO ej_renum VALUES (1, 'O1', 'N1', 7); INSERT INTO ej_missing_target VALUES ('move', 'O1', 'N2');");

    await runSkipMissingTargets(database);

    expect(await renumberRows(database)).toEqual([{ old_id: "1", old_ref: "O1", new_ref: "N1", points: "7" }]);
    expect(await heldRows(database)).toEqual([]);
  });

  it("should keep a renumber row in ej_renum and not hold it when the missing row has src split", async () => {
    await database.exec("INSERT INTO ej_renum VALUES (1, 'O1', 'N1', 7); INSERT INTO ej_missing_target VALUES ('split', 'O1', 'N1');");

    await runSkipMissingTargets(database);

    expect(await renumberRows(database)).toEqual([{ old_id: "1", old_ref: "O1", new_ref: "N1", points: "7" }]);
    expect(await heldRows(database)).toEqual([]);
  });

  it("should hold only the renumber row that matches a missing move target when two renumber rows exist", async () => {
    await database.exec(
      "INSERT INTO ej_renum VALUES (1, 'O1', 'N1', 7), (2, 'O2', 'N2', 3); INSERT INTO ej_missing_target VALUES ('move', 'O1', 'N1');"
    );

    await runSkipMissingTargets(database);

    expect(await heldRows(database)).toEqual([
      { old_id: "1", old_ref: "O1", new_ref: "N1", idcalle: null, points: "7", reason: "move_target_missing" },
    ]);
    expect(await renumberRows(database)).toEqual([{ old_id: "2", old_ref: "O2", new_ref: "N2", points: "3" }]);
  });
});

describe("buildDropInvalidChoicesSql against PostgreSQL", () => {
  let database: PGlite;

  beforeEach(async () => {
    database = await createDropDatabase();
  }, SETUP_TIMEOUT_MS);

  afterEach(async () => {
    await database.close();
  });

  it("should keep a choice whose point is a review point of its split and whose piece is one of its pieces", async () => {
    await database.exec(
      "INSERT INTO ej_acc_choice VALUES ('A', '10', 'P1'); INSERT INTO ej_split_pts VALUES ('A', 10, 'review_required'); INSERT INTO ej_split VALUES ('A', 'P1');"
    );

    expect(await remainingChoices(database)).toEqual(["A|10|P1"]);
  });

  it("should drop a choice whose point is not a review point (null reason)", async () => {
    await database.exec(
      "INSERT INTO ej_acc_choice VALUES ('A', '10', 'P1'); INSERT INTO ej_split_pts VALUES ('A', 10, NULL); INSERT INTO ej_split VALUES ('A', 'P1');"
    );

    expect(await remainingChoices(database)).toEqual([]);
  });

  it("should drop a choice whose piece is not one of its split's pieces", async () => {
    await database.exec(
      "INSERT INTO ej_acc_choice VALUES ('A', '10', 'P9'); INSERT INTO ej_split_pts VALUES ('A', 10, 'review_required'); INSERT INTO ej_split VALUES ('A', 'P1');"
    );

    expect(await remainingChoices(database)).toEqual([]);
  });

  it("should keep a choice for a held split, since the split plan ignores it", async () => {
    await database.exec(
      "INSERT INTO ej_acc_choice VALUES ('H', '20', 'Q1'); INSERT INTO ej_split_pts VALUES ('H', 20, 'review_required'); INSERT INTO ej_split VALUES ('H', 'Q1');"
    );

    expect(await remainingChoices(database)).toEqual(["H|20|Q1"]);
  });

  it("should drop only the invalid choices and keep the valid ones when mixed", async () => {
    await database.exec(
      [
        "INSERT INTO ej_acc_choice VALUES ('A', '10', 'P1'), ('A', '11', 'P1'), ('A', '10', 'P9'), ('B', '30', 'Q1');",
        "INSERT INTO ej_split_pts VALUES ('A', 10, 'review_required'), ('A', 11, NULL), ('B', 30, 'review_required');",
        "INSERT INTO ej_split VALUES ('A', 'P1'), ('B', 'Q1');",
      ].join(" ")
    );

    expect(await remainingChoices(database)).toEqual(["A|10|P1", "B|30|Q1"]);
  });

  it("should delete nothing and leave the table empty when there are no choices", async () => {
    await database.exec("INSERT INTO ej_split_pts VALUES ('A', 10, 'review_required'); INSERT INTO ej_split VALUES ('A', 'P1');");

    expect(await remainingChoices(database)).toEqual([]);
  });

  it("should keep a choice naming an existing section listed for its point, and drop the same section for another point", async () => {
    await database.exec(
      "INSERT INTO ej_acc_choice VALUES ('A', '10', 'E1'), ('A', '11', 'E1'); INSERT INTO ej_split_pts VALUES ('A', 10, 'ambiguous'), ('A', 11, 'ambiguous'); INSERT INTO ej_split_cand VALUES ('A', 10, 'E1');"
    );

    expect(await remainingChoices(database)).toEqual(["A|10|E1"]);
  });

  it("should drop a choice whose point id is absent from the review points of the split", async () => {
    await database.exec(
      "INSERT INTO ej_acc_choice VALUES ('A', '99', 'P1'); INSERT INTO ej_split_pts VALUES ('A', 10, 'review_required'); INSERT INTO ej_split VALUES ('A', 'P1');"
    );

    expect(await remainingChoices(database)).toEqual([]);
  });
});
