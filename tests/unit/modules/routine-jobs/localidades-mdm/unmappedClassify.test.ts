import { describe, expect, it } from "vitest";
import {
  classifyUnmapped,
  duplicateCodesBlockersOf,
  inViewsBlockersOf,
  type UnmappedSinMapeoRow,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/unmappedClassify";

const sinMapeoRow = (code: string, cnv: string | null, hasGeometry: boolean): UnmappedSinMapeoRow => ({
  code,
  name: `Nombre ${code}`,
  localidadCodigoCnv: cnv,
  hasGeometry,
});

describe("classifyUnmapped (LM-14)", () => {
  it("should split final and sin mapeo codes into new, blocking, absent and geometry-source groups", () => {
    const analysis = classifyUnmapped({
      finalRows: ["A", "B", "C", "D", "F", "G"].map((code) => ({ code, name: `Nombre ${code}` })),
      viewCodes: new Set(["B"]),
      sinMapeoRows: [
        sinMapeoRow("B", "X9", true),
        sinMapeoRow("C", "I1", false),
        sinMapeoRow("E", "K1", false),
        sinMapeoRow("F", "N1", false),
        sinMapeoRow("G", null, false),
      ],
      ineCodes: new Set(["I1"]),
      correoCodes: new Set(["K1"]),
    });
    const codesOf = (rows: { code: string }[]) => rows.map((row) => row.code);

    expect(codesOf(analysis.newUnmapped)).toEqual(["A", "D"]);
    expect(codesOf(analysis.inViews)).toEqual(["B"]);
    expect(codesOf(analysis.notInFinal)).toEqual(["E"]);
    expect(codesOf(analysis.geometryIne)).toEqual(["C"]);
    expect(codesOf(analysis.geometryCorreo)).toEqual(["E"]);
    expect(codesOf(analysis.geometryNone)).toEqual(["F"]);
    expect(codesOf(analysis.withoutCode)).toEqual(["G"]);
    expect(inViewsBlockersOf(analysis.inViews)).toEqual([expect.stringContaining("B")]);
    expect(inViewsBlockersOf([])).toEqual([]);
  });

  it("should block a code repeated in sin mapeo and list it, and pass when every code is unique", () => {
    const blockers = duplicateCodesBlockersOf([
      sinMapeoRow("A", null, false),
      sinMapeoRow("B", null, false),
      sinMapeoRow("A", "X1", true),
    ]);

    expect(blockers).toHaveLength(1);
    expect(blockers[0]).toContain(": A.");
    expect(blockers[0]).not.toContain("B");
    expect(duplicateCodesBlockersOf([sinMapeoRow("A", null, false), sinMapeoRow("B", null, false)])).toEqual([]);
  });
});
