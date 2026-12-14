import { describe, expect, it } from "vitest";
import {
  buildLocalidadRecords,
  normalizeCatalogRows,
  normalizeMappingRows,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/normalize";
import {
  catalogBlockersOf,
  fileWarningsOf,
  lengthBlockersOf,
  mappingBlockersOf,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/validation";

describe("buildLocalidadRecords (LM-7)", () => {
  it("should keep a trailing no-break space in a name and trim only the ASCII edge spaces", () => {
    const catalog = normalizeCatalogRows([
      { code: "AAAAA", name: "  Alfa ", isoCode: "AA" },
      { code: "BBBBB", name: " Beta ", isoCode: "BB" },
    ]);

    const records = buildLocalidadRecords(catalog, []);

    expect(records.map((record) => record.name)).toEqual(["Alfa ", "Beta"]);
  });

  it("should derive iso code and accent-free alias, keeping Ñ, and pivot each system into its columns", () => {
    const catalog = normalizeCatalogRows([{ code: "12ABC", name: " Ñandú Ética Íñigo ", isoCode: "12" }]);
    const mapping = normalizeMappingRows([
      { code: "12ABC", system: "tlk", systemCode: "T9" },
      { code: "12ABC", system: "TINCO", systemCode: "TN-1" },
    ]);

    const [record] = buildLocalidadRecords(catalog, mapping);

    expect(record).toMatchObject({
      code: "12ABC",
      name: "Ñandú Ética Íñigo",
      iso_code: "12",
      name_alias: "ÑANDU ETICA IÑIGO",
      system_acm: null,
      system_tlk: "TLK",
      system_code_tlk: "T9",
      system_tinco: "TINCO",
      system_code_tinco: "TN-1",
    });
  });

  it("should stringify ACM codes 12.0 and numeric 12 as '12' and leave an unmapped code with NULL system columns", () => {
    const catalog = normalizeCatalogRows([
      { code: "12ABC", name: "Uno", isoCode: "12" },
      { code: "34XYZ", name: "Dos", isoCode: "34" },
      { code: "MAPSS", name: "Sin mapeo", isoCode: "MA" },
    ]);
    const mapping = normalizeMappingRows([
      { code: "12ABC", system: "ACM", systemCode: 12 },
      { code: "34XYZ", system: "ACM", systemCode: "12.0" },
      { code: "34XYZ", system: "TINCO", systemCode: "   " },
    ]);

    const records = buildLocalidadRecords(catalog, mapping);

    expect(records.find((record) => record.code === "12ABC")?.system_code_acm).toBe("12");
    expect(records.find((record) => record.code === "34XYZ")).toMatchObject({
      system_acm: "ACM",
      system_code_acm: "12",
      system_tinco: "TINCO",
      system_code_tinco: null,
    });
    expect(records.find((record) => record.code === "MAPSS")).toMatchObject({
      system_acm: null,
      system_code_acm: null,
      system_tlk: null,
      system_code_tlk: null,
      system_tinco: null,
      system_code_tinco: null,
    });
  });
});

describe("catalog and mapping blockers (LM-8)", () => {
  it("should block a catalog row with an empty name and list its code", () => {
    const catalog = normalizeCatalogRows([
      { code: "AAAAA", name: "   ", isoCode: "AA" },
      { code: "BBBBB", name: "Beta", isoCode: "BB" },
    ]);

    const blockers = catalogBlockersOf(catalog);

    expect(blockers).toHaveLength(1);
    expect(blockers[0]).toContain("AAAAA");
    expect(blockers[0]).not.toContain("BBBBB");
  });

  it("should block an empty catalog, a duplicate catalog code and a code that is not 5 characters", () => {
    expect(catalogBlockersOf([])).toEqual([expect.stringContaining("no tiene filas")]);

    const catalog = normalizeCatalogRows([
      { code: "AAAAA", name: "Uno", isoCode: "AA" },
      { code: "AAAAA", name: "Repetida", isoCode: "AA" },
      { code: "AB12", name: "Corto", isoCode: "AB" },
    ]);
    const blockers = catalogBlockersOf(catalog);

    expect(blockers).toHaveLength(2);
    expect(blockers[0]).toContain("AB12 (fila 4)");
    expect(blockers[1]).toContain("AAAAA");
    expect(blockers[1]).toContain("repetido");
  });

  it("should block an unknown system, a repeated code-system pair and a mapping code missing from the catalog", () => {
    const mapping = normalizeMappingRows([
      { code: "AAAAA", system: "ACM", systemCode: "1" },
      { code: "AAAAA", system: "XXX", systemCode: "2" },
      { code: "AAAAA", system: "ACM", systemCode: "3" },
      { code: "ZZZZZ", system: "TLK", systemCode: "4" },
    ]);

    const blockers = mappingBlockersOf(mapping, new Set(["AAAAA"]));

    expect(blockers).toHaveLength(3);
    expect(blockers[0]).toContain('sistema "XXX"');
    expect(blockers[1]).toContain("AAAAA / ACM");
    expect(blockers[2]).toContain("ZZZZZ");
  });
});

describe("lengthBlockersOf (LM-8)", () => {
  it("should block a name longer than its column limit and name the code", () => {
    const catalog = normalizeCatalogRows([{ code: "AAAAA", name: "Demasiado largo", isoCode: "AA" }]);
    const records = buildLocalidadRecords(catalog, []);

    const blockers = lengthBlockersOf(records, { name: 5 });

    expect(blockers).toHaveLength(1);
    expect(blockers[0]).toContain('"name"');
    expect(blockers[0]).toContain("máximo 5");
    expect(blockers[0]).toContain("AAAAA");
  });
});

describe("fileWarningsOf (LM-8)", () => {
  it("should warn about a catalog code without mapping and an isoCode that differs from the code, without blocking", () => {
    const catalog = normalizeCatalogRows([
      { code: "AAAAA", name: "Uno", isoCode: "AA" },
      { code: "BBBBB", name: "Dos", isoCode: "BX" },
      { code: "CCCCC", name: "Tres", isoCode: "CC" },
    ]);
    const mapping = normalizeMappingRows([
      { code: "AAAAA", system: "ACM", systemCode: "1" },
      { code: "BBBBB", system: "ACM", systemCode: "2" },
    ]);

    const warnings = fileWarningsOf(catalog, mapping);

    expect(catalogBlockersOf(catalog)).toEqual([]);
    expect(mappingBlockersOf(mapping, new Set(["AAAAA", "BBBBB", "CCCCC"]))).toEqual([]);
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain("CCCCC");
    expect(warnings[1]).toContain("BBBBB (isoCode BX)");
  });
});
