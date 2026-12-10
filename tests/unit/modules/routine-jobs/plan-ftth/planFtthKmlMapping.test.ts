import { describe, expect, it } from "vitest";
import { readKmlPlacemarks } from "@/modules/routine-jobs/jobs/plan-ftth/domain/kmlReader";
import { buildPlanFtthKml } from "@/modules/routine-jobs/jobs/plan-ftth/domain/kmlWriter";
import { buildPlanFtthLoad } from "@/modules/routine-jobs/jobs/plan-ftth/domain/placemarkRows";
import { kmlOf, placemarkOf, POINT } from "./planFtthFixtures";

const loadOf = (kml: string) => buildPlanFtthLoad(readKmlPlacemarks(kml), "2026");

const RING_KML =
  "<Polygon><outerBoundaryIs><LinearRing><coordinates>-56.1,-34.9 -56,-34.9 -56,-34.8 -56.1,-34.9</coordinates></LinearRing></outerBoundaryIs></Polygon>";

describe("plan-ftth KML writer", () => {
  it("should escape XML in name and description and read the placemark back with readKmlPlacemarks", () => {
    const kml = buildPlanFtthKml("Plan & <FTTH>", [
      { conca: 'EDF1|C01|"ZONA"', fuente_geom: "PLANO <A> & 'B'", kml: RING_KML },
    ]);

    expect(kml).toContain("<name>Plan &amp; &lt;FTTH&gt;</name>");
    expect(readKmlPlacemarks(kml)).toEqual([
      {
        name: 'EDF1|C01|"ZONA"',
        description: "PLANO <A> & 'B'",
        geometry: { kind: "polygon", rings: ["-56.1,-34.9 -56,-34.9 -56,-34.8 -56.1,-34.9"] },
      },
    ]);
  });

  it("should omit the description element when fuente_geom is null or empty", () => {
    const kml = buildPlanFtthKml("Plan FTTH 2026", [
      { conca: "EDF1|C01|ZONA-1", fuente_geom: null, kml: POINT },
      { conca: "EDF2|C02|ZONA-2", fuente_geom: "", kml: POINT },
    ]);

    expect(kml).not.toContain("<description>");
    expect(readKmlPlacemarks(kml).map((placemark) => placemark.description)).toEqual([null, null]);
  });
});

describe("plan-ftth KML reader and row mapping", () => {
  it("should map a polygon placemark to a plan row with its name split into edificio, cable and cd_zona", () => {
    const load = loadOf(kmlOf(placemarkOf("EDF1|C01|ZONA-1")));

    expect(load.blockers).toEqual([]);
    expect(load.warnings).toEqual([]);
    expect(load.rows).toEqual([
      {
        conca: "EDF1|C01|ZONA-1",
        edificio: "EDF1",
        cable: "C01",
        cd_zona: "ZONA-1",
        plan: "2026",
        fuente_geom: "PLANO ABC",
        geom: {
          type: "Polygon",
          coordinates: [
            [
              [-56.1, -34.9],
              [-56, -34.9],
              [-56, -34.8],
              [-56.1, -34.9],
            ],
          ],
        },
      },
    ]);
  });

  it("should load an RGN building prefix as RNG and warn about the change", () => {
    const load = loadOf(kmlOf(placemarkOf("RGN12|C01|ZONA-1")));

    expect(load.blockers).toEqual([]);
    expect(load.rows).toHaveLength(1);
    expect(load.rows[0]).toMatchObject({ conca: "RNG12|C01|ZONA-1", edificio: "RNG12" });
    expect(load.warnings).toEqual(['El placemark "RGN12|C01|ZONA-1": el edificio RGN12 se carga como RNG12.']);
  });

  it("should turn a Point placemark and a name without three parts into blockers and no rows", () => {
    const load = loadOf(kmlOf(placemarkOf("EDF2|C02|ZONA-2", POINT), placemarkOf("EDF3|C03")));

    expect(load.rows).toEqual([]);
    expect(load.blockers).toEqual([
      'El placemark "EDF2|C02|ZONA-2": tiene una geometría Point: solo se admite Polygon.',
      'El placemark "EDF3|C03": el nombre debe tener tres partes no vacías separadas por "|" (edificio|cable|cd_zona).',
    ]);
  });
});
