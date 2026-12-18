import { describe, expect, it } from "vitest";
import type { ShapeLocality, ShapeFeatureRef } from "@/modules/routine-jobs/jobs/localidades-mdm/domain/shapeMatch";
import type { ShapeUpload } from "@/modules/routine-jobs/jobs/localidades-mdm/types";
import { shapeOutcomeOf } from "@/modules/routine-jobs/jobs/localidades-mdm/services/unmappedShapes";

const POLYGON = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };

const LOCALITY: ShapeLocality = { code: "AA001", nameAlias: "ALFA", hasShape: false, oficial: false, hasOfficialMatch: false };

const feature: ShapeFeatureRef = { line: 1, code: "AA001", name: "Alfa", prefix: null, geometry: POLYGON };

const upload = (overrides: Partial<ShapeUpload> = {}): ShapeUpload => ({
  fileName: "localidades.shp",
  srid: 4326,
  label: "Shape CGEO",
  codeAttribute: true,
  prefixAttribute: false,
  features: [feature],
  accepted: [1],
  ...overrides,
});

describe("shapeOutcomeOf clashes (LG-19)", () => {
  it("should block an accepted shape whose locality this run already writes, and write nothing for it", () => {
    const clashing = shapeOutcomeOf(upload(), [LOCALITY], new Set(["AA001"]));
    const clean = shapeOutcomeOf(upload(), [LOCALITY], new Set());

    expect(clashing.matches[0].clashes).toBe(true);
    expect(clashing.blockers).toEqual([expect.stringContaining("localidad recibe ya otra geometría en esta carga")]);
    expect(clashing.writes).toEqual([]);
    expect(clean.blockers).toEqual([]);
    expect(clean.writes.map((write) => write.code)).toEqual(["AA001"]);
  });
});
