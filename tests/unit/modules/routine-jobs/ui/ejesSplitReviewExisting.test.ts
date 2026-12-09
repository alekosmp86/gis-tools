import { describe, expect, it } from "vitest";
import { candidateNameOf, suggestedChoicesOf } from "@/modules/routine-jobs/ui/ejes-ide/splitReview/ejesSplitReviewView";
import { EJES_CANDIDATE_KIND, EJES_POINT_REASON, type EjesCandidateKind } from "@/modules/routine-jobs/jobs/ejes-ide/constants";
import type { EjesSplitReviewPoint } from "@/modules/routine-jobs/jobs/ejes-ide/types";

const reviewPointOf = (pointId: string, suggestedKind: EjesCandidateKind, suggestedRef: string): EjesSplitReviewPoint => ({
  pointId,
  reason: EJES_POINT_REASON.AMBIGUOUS,
  number: null,
  letter: null,
  km: null,
  circulationWay: null,
  geometry: null,
  pointStreet: null,
  candidates: [{ newRef: suggestedRef, distance: 35, isSuggestion: true, kind: suggestedKind }],
});

describe("suggestedChoicesOf with existing sections", () => {
  it("should skip a point whose suggestion is an existing section and keep a point whose suggestion is a piece", () => {
    const points = [reviewPointOf("90", EJES_CANDIDATE_KIND.EXISTING, "6005"), reviewPointOf("100", EJES_CANDIDATE_KIND.PIECE, "6003")];

    expect(suggestedChoicesOf(points, new Map())).toEqual([{ pointId: "100", newRef: "6003" }]);
  });
});

describe("candidateNameOf", () => {
  it("should name an existing section candidate 'Tramo existente <ref>' when its kind is existing", () => {
    expect(candidateNameOf(EJES_CANDIDATE_KIND.EXISTING, "6005")).toBe("Tramo existente 6005");
  });
});
