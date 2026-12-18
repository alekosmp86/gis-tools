import { describe, expect, it } from "vitest";
import {
  classifyGeometria,
  type LocalidadFacts,
  type OfficialFact,
  type RowFact,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/unmappedClassify";

const row = (overrides: Partial<RowFact> = {}): RowFact => ({
  oficial: false,
  fuente: null,
  codigoFuente: null,
  fuenteRef: null,
  hasShape: false,
  ...overrides,
});

const official = (overrides: Partial<OfficialFact> = {}): OfficialFact => ({
  id: "1",
  codigo: "AA001",
  nombre: "Nombre",
  fuente: "LOCALIDAD CENSAL",
  supported: true,
  sameShape: false,
  ...overrides,
});

const fact = (code: string, overrides: Partial<LocalidadFacts> = {}): LocalidadFacts => ({
  code,
  name: `Nombre ${code}`,
  nameAlias: null,
  row: row(),
  official: null,
  fillIne: null,
  ...overrides,
});

const codesOf = (refs: { code: string }[]): string[] => refs.map((ref) => ref.code);

describe("classifyGeometria (LG-8)", () => {
  it("should place each code in its class: new official, without shape, fill from INE, no source and changed official, and list the official codes", () => {
    const analysis = classifyGeometria([
      fact("NEW1", { official: official({ id: "1", codigo: "NEW1" }) }),
      fact("NOSHP"),
      fact("FILLI", { row: row({ codigoFuente: "GG9" }), fillIne: { id: "7", supported: true } }),
      fact("NOSRC", { row: row({ codigoFuente: "Z9" }) }),
      fact("SAME", {
        row: row({ oficial: true, fuente: "LOCALIDAD CENSAL", fuenteRef: "10", hasShape: true }),
        official: official({ id: "10", sameShape: true }),
      }),
    ]);

    expect(analysis.finalRows).toBe(5);
    expect(codesOf(analysis.newOfficial)).toEqual(["NEW1"]);
    expect(analysis.newOfficial[0].detail).toBe("LOCALIDAD CENSAL · código NEW1");
    expect(codesOf(analysis.withoutShape)).toEqual(["NOSHP"]);
    expect(codesOf(analysis.fillIne)).toEqual(["FILLI"]);
    expect(codesOf(analysis.noSource)).toEqual(["NOSRC"]);
    expect(codesOf(analysis.changedOfficial)).toEqual([]);
    expect(analysis.officialCodes).toEqual(["NEW1", "SAME"]);
    expect(analysis.eligible).toEqual([{ code: "NOSHP", name: "Nombre NOSHP" }]);
  });

  it("should replace a manual row with a shape by its official match, with the previous source in the detail", () => {
    const analysis = classifyGeometria([
      fact("REPL", {
        row: row({ fuente: "INE", fuenteRef: "7", codigoFuente: "GG9", hasShape: true }),
        official: official({ id: "2", codigo: "BBT9", sameShape: true }),
      }),
    ]);

    expect(codesOf(analysis.replaced)).toEqual(["REPL"]);
    expect(analysis.replaced[0].detail).toBe("antes: INE");
    expect(analysis.officialCodes).toEqual(["REPL"]);
    expect(analysis.eligible).toEqual([]);
  });
});
