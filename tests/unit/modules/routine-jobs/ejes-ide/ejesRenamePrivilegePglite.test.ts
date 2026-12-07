import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assertEjesLoadReady } from "@/modules/routine-jobs/jobs/ejes-ide/services/preflight";
import type { EjesLoadContext } from "@/modules/routine-jobs/jobs/ejes-ide/types";
import { createEjesDatabase, loadContextOn, sessionOn } from "../ejes-calles/ejesLoadHarness";

const HOOK_TIMEOUT_MS = 60_000;

describe("ejes load preflight for accepted renames on PGlite", () => {
  let database: PGlite;

  beforeEach(async () => {
    database = await createEjesDatabase(PGlite);
    await database.exec("CREATE ROLE loader_no_update NOLOGIN");
    await database.exec(
      "GRANT USAGE ON SCHEMA carto, bdj_carto TO loader_no_update; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA carto, bdj_carto TO loader_no_update; GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA carto TO loader_no_update; REVOKE UPDATE ON carto.circulation_way FROM loader_no_update; SET ROLE loader_no_update"
    );
  }, HOOK_TIMEOUT_MS);

  afterEach(async () => {
    await database.exec("RESET ROLE").catch(() => undefined);
    await database.close();
  }, HOOK_TIMEOUT_MS);

  it("should require UPDATE on circulation_way only when renames are accepted (EJL-31)", async () => {
    const context = (await loadContextOn(database)) as unknown as EjesLoadContext;

    await expect(assertEjesLoadReady(sessionOn(database), context, [], false, true)).rejects.toThrow(
      /No tiene privilegio UPDATE sobre la tabla carto\.circulation_way/
    );
    await expect(assertEjesLoadReady(sessionOn(database), context, [], false, false)).resolves.toEqual(expect.any(Array));
  }, HOOK_TIMEOUT_MS);
});
