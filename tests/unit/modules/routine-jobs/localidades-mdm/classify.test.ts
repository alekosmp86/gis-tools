import { describe, expect, it } from "vitest";
import { classifyLocalidades, renamedOf } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/classify";
import type { LocalidadRecord } from "@/modules/routine-jobs/jobs/localidades-mdm/types";

const recordOf = (code: string, name: string, overrides: Partial<LocalidadRecord> = {}): LocalidadRecord => ({
  code,
  name,
  iso_code: code.slice(0, 2),
  name_alias: name.toUpperCase(),
  system_acm: null,
  system_code_acm: null,
  system_tlk: null,
  system_code_tlk: null,
  system_tinco: null,
  system_code_tinco: null,
  ...overrides,
});

describe("classifyLocalidades (LM-9)", () => {
  it("should classify new, changed with its columns, unchanged, renamed and absent codes null-safely", () => {
    const current = [
      recordOf("AAAAA", "Alfa"),
      recordOf("BBBBB", "Beta"),
      recordOf("CCCCC", "Gamma"),
      recordOf("DDDDD", "Delta"),
    ];
    const incoming = [
      recordOf("AAAAA", "Alfa"),
      recordOf("BBBBB", "Beta Nueva", { name_alias: "BETA NUEVA", system_tlk: "TLK", system_code_tlk: "T1" }),
      recordOf("CCCCC", "Gamma"),
      recordOf("EEEEE", "Echo"),
    ];

    const analysis = classifyLocalidades(current, incoming);
    const renamed = renamedOf(analysis.changed);

    expect(analysis.unchanged).toBe(2);
    expect(analysis.newCodes).toEqual([{ code: "EEEEE", name: "Echo" }]);
    expect(analysis.changed).toEqual([
      {
        code: "BBBBB",
        name: "Beta Nueva",
        previousName: "Beta",
        columns: ["name", "name_alias", "system_tlk", "system_code_tlk"],
      },
    ]);
    expect(renamed.map((change) => change.code)).toEqual(["BBBBB"]);
    expect(analysis.absent).toEqual([{ code: "DDDDD", name: "Delta" }]);
  });
});
