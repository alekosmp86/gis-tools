import { describe, expect, it } from "vitest";
import { EJES_DEFAULT_TABLES, EJES_ROLES } from "@/modules/routine-jobs/jobs/ejes-ide/constants";
import { ejesAnalysisKeyOf } from "@/modules/routine-jobs/ui/ejes-ide/shared/ejesIdeAnalysisKey";

const base = {
  connection: { host: "h", port: "5432", db_name: "d", user: "u", password: "p" },
  tables: Object.fromEntries(EJES_ROLES.map((role) => [role, EJES_DEFAULT_TABLES[role]])) as never,
  department: "ARTIGAS",
};

describe("ejesAnalysisKeyOf", () => {
  it("should change with the department", () => {
    expect(ejesAnalysisKeyOf({ ...base, department: "SALTO" })).not.toBe(ejesAnalysisKeyOf(base));
  });

  it("should stay the same for the same inputs", () => {
    expect(ejesAnalysisKeyOf(base)).toBe(ejesAnalysisKeyOf({ ...base }));
  });
});
