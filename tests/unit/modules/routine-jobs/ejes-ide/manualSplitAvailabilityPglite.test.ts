import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MANUAL_SPLIT_REASON } from "@/modules/routine-jobs/jobs/ejes-ide/constants";
import { MANUAL_CTE, manualSplitCtes, manualSplitsValuesCte } from "@/modules/routine-jobs/jobs/ejes-ide/domain/manualSplitSql";
import type { EjesManualSplit } from "@/modules/routine-jobs/jobs/ejes-ide/types";

const SETUP_TIMEOUT_MS = 60_000;
const OLD_REF = "961003";

/** No PostGIS: a geometry is a text value and every spatial function is a stub; only the availability and reason columns are checked. */
const GEOMETRY_STUBS_SQL = `
  CREATE DOMAIN geometry AS text;
  CREATE FUNCTION geom_keep(geometry, geometry) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE AGGREGATE ST_Collect(geometry) (SFUNC = geom_keep, STYPE = geometry);
  CREATE AGGREGATE ST_Union(geometry) (SFUNC = geom_keep, STYPE = geometry);
  CREATE FUNCTION ST_Length(geometry) RETURNS float8 AS $$ SELECT length($1::text)::float8 $$ LANGUAGE sql;
  CREATE FUNCTION ST_Intersection(geometry, geometry) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_Difference(geometry, geometry) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
  CREATE FUNCTION ST_Buffer(geometry, float8) RETURNS geometry AS $$ SELECT $1 $$ LANGUAGE sql;
`;

/** The analysis CTEs the manual split reads: one row per removed section, per new piece, per classified reftramo, per carto count. */
const INPUT_TABLES_SQL = `
  CREATE TABLE removed_rest (id bigint, ref text, idcalle text, len float8, geometry geometry);
  CREATE TABLE new_rest (ref text, idcalle text, geom geometry);
  CREATE TABLE classified (ref text, is_new boolean, geom_changed boolean, geom geometry);
  CREATE TABLE single_copy_refs (ref text);
  CREATE TABLE cur_rows (ref text, rows bigint);
`;

type Verdict = { valid: boolean; reason: string | null };

async function createDatabase(): Promise<PGlite> {
  const database = new PGlite();
  await database.exec(GEOMETRY_STUBS_SQL);
  await database.exec(INPUT_TABLES_SQL);
  return database;
}

async function addRemovedSection(database: PGlite, ref: string = OLD_REF, len = 10): Promise<void> {
  await database.query("INSERT INTO removed_rest (id, ref, idcalle, len, geometry) VALUES (1, $1, '10', $2, '0:10')", [ref, len]);
}

/** A new piece in staging: in `new_rest` and `classified`, one kept copy unless `copies` says otherwise. */
async function addNewPiece(database: PGlite, ref: string, options: { copies?: number; held?: boolean } = {}): Promise<void> {
  const { copies = 1, held = false } = options;
  await database.query("INSERT INTO classified (ref, is_new, geom_changed, geom) VALUES ($1, true, false, '5:12')", [ref]);
  if (!held) await database.query("INSERT INTO new_rest (ref, idcalle, geom) VALUES ($1, '10', '5:12')", [ref]);
  if (copies === 1) await database.query("INSERT INTO single_copy_refs (ref) VALUES ($1)", [ref]);
}

/** A piece already in carto: classified as not new, with its carto row count and its staging copies. */
async function addCartoPiece(
  database: PGlite,
  ref: string,
  options: { changed?: boolean; rows?: number | null; copies?: number } = {}
): Promise<void> {
  const { changed = false, rows = 1, copies = 1 } = options;
  await database.query("INSERT INTO classified (ref, is_new, geom_changed, geom) VALUES ($1, false, $2, '5:12')", [ref, changed]);
  if (rows !== null) await database.query("INSERT INTO cur_rows (ref, rows) VALUES ($1, $2)", [ref, rows]);
  if (copies === 1) await database.query("INSERT INTO single_copy_refs (ref) VALUES ($1)", [ref]);
}

async function verdictsOf(database: PGlite, groups: readonly EjesManualSplit[]): Promise<Record<string, Verdict>> {
  const sql = [
    `WITH ${manualSplitsValuesCte(groups)}`,
    ...manualSplitCtes().map((cte) => `, ${cte}`),
    `SELECT g.old_ref AS old_ref, g.valid AS valid, g.reason AS reason FROM "${MANUAL_CTE.GROUPS}" AS g`,
  ].join(" ");
  const result = await database.query<{ old_ref: string; valid: boolean; reason: string | null }>(sql);
  return Object.fromEntries(result.rows.map((row) => [row.old_ref, { valid: row.valid, reason: row.reason }]));
}

const groupOf = (newRefs: string[], oldRef: string = OLD_REF): EjesManualSplit => ({ oldRef, newRefs });

describe("ejes-ide manual split availability against PostgreSQL (manualSplitCtes)", () => {
  let database: PGlite;

  beforeEach(async () => {
    database = await createDatabase();
  }, SETUP_TIMEOUT_MS);

  afterEach(async () => {
    await database.close();
  });

  describe("pieces that are new sections", () => {
    it("should apply the group when every listed piece is a new section with one kept copy", async () => {
      await addRemovedSection(database);
      await addNewPiece(database, "1041119");
      await addNewPiece(database, "1041120");

      const verdicts = await verdictsOf(database, [groupOf(["1041119", "1041120"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: true, reason: null });
    });

    it("should ignore the group with piece_unavailable when a new piece has several kept copies", async () => {
      await addRemovedSection(database);
      await addNewPiece(database, "1041119");
      await addNewPiece(database, "1041120", { copies: 2 });

      const verdicts = await verdictsOf(database, [groupOf(["1041119", "1041120"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE });
    });

    it("should ignore the group with piece_unavailable when a new piece is a held renumber partner, out of new_rest", async () => {
      await addRemovedSection(database);
      await addNewPiece(database, "1041119");
      await addNewPiece(database, "1041120", { held: true });

      const verdicts = await verdictsOf(database, [groupOf(["1041119", "1041120"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE });
    });
  });

  describe("pieces already in carto", () => {
    it("should apply the group when a listed piece is in carto with the same geometry, one carto row and one kept copy", async () => {
      await addRemovedSection(database);
      await addCartoPiece(database, "1041119");

      const verdicts = await verdictsOf(database, [groupOf(["1041119"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: true, reason: null });
    });

    it("should apply the group when it mixes a new piece with an unchanged piece in carto", async () => {
      await addRemovedSection(database);
      await addNewPiece(database, "1041119");
      await addCartoPiece(database, "1041120");

      const verdicts = await verdictsOf(database, [groupOf(["1041119", "1041120"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: true, reason: null });
    });

    it("should ignore the group with piece_changed when a listed piece is in carto with another geometry", async () => {
      await addRemovedSection(database);
      await addCartoPiece(database, "1041119", { changed: true });

      const verdicts = await verdictsOf(database, [groupOf(["1041119"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.PIECE_CHANGED });
    });

    it("should ignore the group with piece_changed when one piece is new and the other is changed in carto", async () => {
      await addRemovedSection(database);
      await addNewPiece(database, "1041119");
      await addCartoPiece(database, "1041120", { changed: true });

      const verdicts = await verdictsOf(database, [groupOf(["1041119", "1041120"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.PIECE_CHANGED });
    });

    it("should ignore the group with piece_unavailable when an unchanged piece in carto has two carto rows", async () => {
      await addRemovedSection(database);
      await addCartoPiece(database, "1041119", { rows: 2 });

      const verdicts = await verdictsOf(database, [groupOf(["1041119"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE });
    });

    it("should ignore the group with piece_unavailable when an unchanged piece in carto has no carto row", async () => {
      await addRemovedSection(database);
      await addCartoPiece(database, "1041119", { rows: null });

      const verdicts = await verdictsOf(database, [groupOf(["1041119"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE });
    });

    it("should ignore the group with piece_unavailable when an unchanged piece in carto has several kept copies in staging", async () => {
      await addRemovedSection(database);
      await addCartoPiece(database, "1041119", { copies: 2 });

      const verdicts = await verdictsOf(database, [groupOf(["1041119"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE });
    });
  });

  describe("reasons and precedence", () => {
    it("should ignore the group with not_removed when the old section is not removed, even if a piece changed in carto", async () => {
      await addCartoPiece(database, "1041119", { changed: true });

      const verdicts = await verdictsOf(database, [groupOf(["1041119"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.NOT_REMOVED });
    });

    it("should ignore the group with not_removed when the old section has no length", async () => {
      await addRemovedSection(database, OLD_REF, 0);
      await addNewPiece(database, "1041119");

      const verdicts = await verdictsOf(database, [groupOf(["1041119"])]);

      expect(verdicts[OLD_REF]).toEqual({ valid: false, reason: MANUAL_SPLIT_REASON.NOT_REMOVED });
    });

    it("should apply one group and ignore another independently when both are in the same run", async () => {
      await addRemovedSection(database, OLD_REF);
      await addRemovedSection(database, "961004");
      await addNewPiece(database, "1041119");
      await addCartoPiece(database, "1041120", { changed: true });

      const verdicts = await verdictsOf(database, [groupOf(["1041119"]), groupOf(["1041120"], "961004")]);

      expect(verdicts).toEqual({
        [OLD_REF]: { valid: true, reason: null },
        "961004": { valid: false, reason: MANUAL_SPLIT_REASON.PIECE_CHANGED },
      });
    });

    it("should list no groups when there are no manual splits", async () => {
      await addRemovedSection(database);
      await addNewPiece(database, "1041119");

      const verdicts = await verdictsOf(database, []);

      expect(verdicts).toEqual({});
    });
  });
});
