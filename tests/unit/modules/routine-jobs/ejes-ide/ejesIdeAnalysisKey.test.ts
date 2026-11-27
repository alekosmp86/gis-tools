import { describe, expect, it } from "vitest";
import { EJES_DEFAULT_TABLES, EJES_ROLES } from "@/modules/routine-jobs/jobs/ejes-ide/constants";
import { ejesAnalysisKeyOf } from "@/modules/routine-jobs/ui/ejes-ide/shared/ejesIdeAnalysisKey";

const base = {
  connection: { host: "h", port: "5432", db_name: "d", user: "u", password: "p" },
  tables: Object.fromEntries(EJES_ROLES.map((role) => [role, EJES_DEFAULT_TABLES[role]])) as never,
  department: "ARTIGAS",
};

describe("ejesAnalysisKeyOf", () => {
  it("should change when a manual split is added, so the analysis has to be repeated", () => {
    const before = ejesAnalysisKeyOf({ ...base, accepted: { twinPicks: [], manualSplits: [] } });
    const after = ejesAnalysisKeyOf({ ...base, accepted: { twinPicks: [], manualSplits: [{ oldRef: "479296", newRefs: ["1041812"] }] } });

    expect(after).not.toBe(before);
  });

  it("should stay the same for the same picks and splits", () => {
    const accepted = { twinPicks: [], manualSplits: [{ oldRef: "479296", newRefs: ["1041812"] }] };

    expect(ejesAnalysisKeyOf({ ...base, accepted })).toBe(ejesAnalysisKeyOf({ ...base, accepted }));
  });
});
