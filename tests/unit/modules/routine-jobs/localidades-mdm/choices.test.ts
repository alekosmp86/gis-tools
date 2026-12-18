import { describe, expect, it } from "vitest";
import {
  choiceCodeBlockersOf,
  choiceEntryBlockersOf,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/choices";
import type { LocalidadChoice } from "@/modules/routine-jobs/jobs/localidades-mdm/types";

const choice = (code: string, id: string): LocalidadChoice => ({ code, source: "ine", id });

describe("choice blockers (LM-29)", () => {
  it("should block a repeated, ineligible, missing or SRID-0 choice and pass a clean set with no blocker", () => {
    const eligible = new Set(["AAAAA", "BBBBB"]);

    const repeated = choiceCodeBlockersOf([choice("AAAAA", "4"), { code: "AAAAA", source: "ine", id: "9" }], eligible);
    const ineligible = choiceCodeBlockersOf([choice("ZZZZZ", "4")], eligible);
    const clean = choiceCodeBlockersOf([choice("AAAAA", "4"), choice("BBBBB", "9")], eligible);
    const missing = choiceEntryBlockersOf(["AAAAA"], []);
    const unsupported = choiceEntryBlockersOf([], ["BBBBB"]);
    const none = choiceEntryBlockersOf([], []);

    expect(repeated).toHaveLength(1);
    expect(repeated[0]).toContain("más de una vez");
    expect(repeated[0]).toContain("AAAAA");
    expect(ineligible).toHaveLength(1);
    expect(ineligible[0]).toContain("ZZZZZ");
    expect(clean).toEqual([]);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain("AAAAA");
    expect(unsupported).toHaveLength(1);
    expect(unsupported[0]).toContain("BBBBB");
    expect(none).toEqual([]);
  });
});
