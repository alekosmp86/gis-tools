import { describe, expect, it } from "vitest";
import {
  matchShapeFeatures,
  SHAPE_MATCH_CLASS,
  type ShapeFeatureRef,
  type ShapeLocality,
} from "@/modules/routine-jobs/jobs/localidades-mdm/domain/shapeMatch";

const POLYGON = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };

const locality = (overrides: Partial<ShapeLocality> & { code: string }): ShapeLocality => ({
  nameAlias: null,
  hasShape: false,
  oficial: false,
  hasOfficialMatch: false,
  ...overrides,
});

const feature = (line: number, overrides: Partial<ShapeFeatureRef> = {}): ShapeFeatureRef => ({
  line,
  code: null,
  name: null,
  prefix: null,
  geometry: POLYGON,
  ...overrides,
});

const LOCALITIES: ShapeLocality[] = [
  locality({ code: "AA001", nameAlias: "ALFA" }),
  locality({ code: "BB002", nameAlias: "BETA", hasShape: true }),
  locality({ code: "CC003", nameAlias: "PENDIENTE" }),
  locality({ code: "DD004", nameAlias: "REPETIDO" }),
  locality({ code: "EE005", nameAlias: "REPETIDO" }),
  locality({ code: "FF006", nameAlias: "OFICIAL", oficial: true, hasShape: true }),
];

describe("matchShapeFeatures (LG-19)", () => {
  it("should match by exact code, then by code without UY, then by a name that is unique, and report ambiguous, official and unmatched features", () => {
    const matches = matchShapeFeatures(
      [
        feature(1, { code: "AA001" }),
        feature(2, { code: "UYBB002" }),
        feature(3, { name: "Pendiente" }),
        feature(4, { name: "Repetido" }),
        feature(5, { code: "FF006" }),
        feature(6, { code: "ZZ999", name: "Nada" }),
      ],
      LOCALITIES
    );

    expect(matches.map((match) => [match.line, match.cls, match.code])).toEqual([
      [1, SHAPE_MATCH_CLASS.FILL, "AA001"],
      [2, SHAPE_MATCH_CLASS.UPDATE, "BB002"],
      [3, SHAPE_MATCH_CLASS.FILL, "CC003"],
      [4, SHAPE_MATCH_CLASS.AMBIGUOUS, null],
      [5, SHAPE_MATCH_CLASS.OFFICIAL, "FF006"],
      [6, SHAPE_MATCH_CLASS.UNMATCHED, null],
    ]);
  });

  it("should mark a Point or an empty polygon as not usable, and keep the match of a usable feature", () => {
    const matches = matchShapeFeatures(
      [
        feature(1, { code: "AA001", geometry: { type: "Point", coordinates: [0, 0] } }),
        feature(2, { code: "CC003", geometry: { type: "MultiPolygon", coordinates: [] } }),
        feature(3, { code: "BB002" }),
      ],
      LOCALITIES
    );

    expect(matches.map((match) => [match.code, match.usable])).toEqual([
      ["AA001", false],
      ["CC003", false],
      ["BB002", true],
    ]);
  });
});

describe("matchShapeFeatures duplicates and departments (LG-19)", () => {
  it("should mark every feature that hits the same locality ambiguous, and match a name only within the feature's department when the upload has a code attribute", () => {
    const duplicates = matchShapeFeatures([feature(1, { code: "AA001" }), feature(2, { code: "AA001" })], LOCALITIES);
    const byPrefix = { byPrefix: true, prefixSet: false };
    const sameDepartment = matchShapeFeatures([feature(3, { code: "CC999", name: "Pendiente" })], LOCALITIES, byPrefix);
    const otherDepartment = matchShapeFeatures([feature(4, { code: "XX999", name: "Pendiente" })], LOCALITIES, byPrefix);
    const withoutCode = matchShapeFeatures([feature(5, { name: "Pendiente" })], LOCALITIES, byPrefix);

    expect(duplicates.map((match) => [match.line, match.cls])).toEqual([
      [1, SHAPE_MATCH_CLASS.AMBIGUOUS],
      [2, SHAPE_MATCH_CLASS.AMBIGUOUS],
    ]);
    expect(sameDepartment[0]).toMatchObject({ cls: SHAPE_MATCH_CLASS.FILL, code: "CC003" });
    expect(otherDepartment[0]).toMatchObject({ cls: SHAPE_MATCH_CLASS.UNMATCHED, code: null });
    expect(withoutCode[0]).toMatchObject({ cls: SHAPE_MATCH_CLASS.UNMATCHED, code: null });
  });
});

describe("matchShapeFeatures prefix attribute (LG-19)", () => {
  it("should match a name within the department of the prefix attribute when the upload has no code attribute, and leave another department unmatched", () => {
    const matches = matchShapeFeatures(
      [feature(1, { name: "Pendiente", prefix: "CC999" }), feature(2, { name: "Pendiente", prefix: "XX999" })],
      LOCALITIES,
      { byPrefix: false, prefixSet: true }
    );

    expect(matches.map((match) => [match.line, match.cls, match.code])).toEqual([
      [1, SHAPE_MATCH_CLASS.FILL, "CC003"],
      [2, SHAPE_MATCH_CLASS.UNMATCHED, null],
    ]);
  });
});
