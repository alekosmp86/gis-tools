import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listSchemas, type CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";

const pgliteSession = (db: PGlite): CatalogQuerySession => ({
  query: async (sql, values) => {
    const result = await db.query<Record<string, unknown>>(sql, values);
    return { rows: result.rows, rowCount: result.affectedRows };
  },
});

describe("listSchemas (real catalog via PGlite)", () => {
  let db: PGlite;

  beforeEach(async () => {
    db = await PGlite.create();
  });

  afterEach(async () => {
    await db.close();
  });

  it("should exclude pg_catalog, pg_toast and information_schema", async () => {
    const schemas = await listSchemas(pgliteSession(db));

    expect(schemas).toEqual(["public"]);
  });
});
