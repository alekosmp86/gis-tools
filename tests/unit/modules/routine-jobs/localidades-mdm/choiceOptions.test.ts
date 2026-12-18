import { describe, expect, it } from "vitest";
import type { LocalidadCandidate } from "@/modules/routine-jobs/jobs/localidades-mdm/types";
import { candidateOptionsOf } from "@/modules/routine-jobs/ui/localidades-mdm/choices/choiceOptions";
import { LOCALIDADES_CHOICE_SUGGESTED_TAG } from "@/modules/routine-jobs/ui/localidades-mdm/localidadesMdmTexts";

const candidate = (id: string, code: string, name: string, department: string): LocalidadCandidate => ({
  source: "ine",
  id,
  code,
  name,
  department,
});

const LOCALITY = { code: "ARBGL", name: "BRIGADIER GENERAL DIEGO LAMAS" };
const CANDIDATES = [
  candidate("1", "ARDLS", "DIEGO LAMAS", "Artigas"),
  candidate("2", "ARZZZ", "Zapata", "Artigas"),
  candidate("3", "RNVGB", "VILLA GENERAL BORGES", "Rivera"),
];

describe("candidateOptionsOf (LM-25 to LM-32)", () => {
  it("should offer only the locality's department by default, with the suggested one first and tagged", () => {
    const { options } = candidateOptionsOf(LOCALITY, CANDIDATES, false);

    expect(options).toHaveLength(2);
    expect(options[0].label).toContain("DIEGO LAMAS");
    expect(options[0].badge).toBe(LOCALIDADES_CHOICE_SUGGESTED_TAG);
    expect(options[1].badge).toBeUndefined();
    expect(options.some((option) => option.label.includes("Rivera"))).toBe(false);
  });

  it("should show every department when all departments are asked for", () => {
    const { options } = candidateOptionsOf(LOCALITY, CANDIDATES, true);

    expect(options).toHaveLength(3);
    expect(options.some((option) => option.label.includes("Rivera"))).toBe(true);
  });
});
