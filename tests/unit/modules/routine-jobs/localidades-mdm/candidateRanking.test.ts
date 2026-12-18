import { describe, expect, it } from "vitest";
import {
  candidatesOfDepartment,
  isSuggestedCandidate,
  rankCandidates,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/candidateRanking";
import type { LocalidadCandidate } from "@/modules/routine-jobs/jobs/localidades-mdm/types";

const candidate = (id: string, code: string, name: string | null): LocalidadCandidate => ({
  source: "ine",
  id,
  code,
  name,
  department: null,
});

describe("rankCandidates (LM-28)", () => {
  it("should order suggested candidates first, then the same department, then the rest, each group alphabetical by name, keeping every candidate", () => {
    const locality = { code: "ARBGL", name: "BRIGADIER GENERAL DIEGO LAMAS" };
    const ranked = rankCandidates(locality, [
      candidate("RN", "RNVGB", "VILLA GENERAL BORGES"),
      candidate("ZAP", "ARZZZ", "Zapata"),
      candidate("CH", "CHMNO", "Bravo"),
      candidate("DIEGO", "ARDLS", "DIEGO LAMAS"),
      candidate("ALFA", "ARAAA", "Alfa"),
    ]);

    expect(ranked.map((entry) => entry.id)).toEqual(["DIEGO", "ALFA", "ZAP", "CH", "RN"]);
  });

  it("should keep the name order for every candidate when the locality name is null", () => {
    const ranked = rankCandidates({ code: "CODE2", name: null }, [candidate("9", "CODE1", "Zeta"), candidate("3", "CODE1", "Alfa")]);

    expect(ranked.map((entry) => entry.name)).toEqual(["Alfa", "Zeta"]);
  });

  it("should suggest a candidate of the same department whose name is a whole-word part of the locality name, and never one of another department", () => {
    const locality = { code: "ARBGL", name: "BRIGADIER GENERAL DIEGO LAMAS" };
    const diego = candidate("ARDLS", "ARDLS", "DIEGO LAMAS");
    const borges = candidate("RNVGB", "RNVGB", "VILLA GENERAL BORGES");

    expect(isSuggestedCandidate(locality, diego)).toBe(true);
    expect(isSuggestedCandidate(locality, borges)).toBe(false);
    expect(rankCandidates(locality, [borges, diego]).map((entry) => entry.id)).toEqual(["ARDLS", "RNVGB"]);
  });

  it("should suggest every qualifying candidate and list them all before the others", () => {
    const locality = { code: "ARBGL", name: "BRIGADIER GENERAL DIEGO LAMAS" };
    const ranked = rankCandidates(locality, [
      candidate("ROSA", "ARROS", "ROSARIO"),
      candidate("LAMAS", "ARLMS", "LAMAS"),
      candidate("DIEGO", "ARDLS", "DIEGO LAMAS"),
    ]);

    expect(ranked.map((entry) => entry.id)).toEqual(["DIEGO", "LAMAS", "ROSA"]);
    expect(ranked.slice(0, 2).every((entry) => isSuggestedCandidate(locality, entry))).toBe(true);
  });

  it("should list by default only the candidates of the locality's department, and none when the department has no candidate", () => {
    const candidates = [candidate("DIEGO", "ARDLS", "DIEGO LAMAS"), candidate("RN", "RNVGB", "VILLA GENERAL BORGES")];

    expect(candidatesOfDepartment({ code: "ARBGL", name: null }, candidates).map((entry) => entry.id)).toEqual(["DIEGO"]);
    expect(candidatesOfDepartment({ code: "ZZBGL", name: null }, candidates)).toEqual([]);
  });
});
