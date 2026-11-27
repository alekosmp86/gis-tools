import { describe, expect, it } from "vitest";
import { acceptedRequestOf, acceptKeysOf, carriedAcceptanceOf, pointChoicesOf } from "@/modules/routine-jobs/ui/ejes-ide/ejesAccept";

const NO_KEYS = { splits: [], plainRemovals: [], merges: [], twinRemovals: [] };

describe("acceptedRequestOf with manual splits", () => {
  it("should send the point choices of a manual split as a split entry", () => {
    const request = acceptedRequestOf(
      NO_KEYS,
      [{ oldRef: "944349", pointId: "1732423", newRef: "1050036" }],
      [],
      [{ oldRef: "944349", newRefs: ["1050036", "1050037"] }]
    );

    expect(request.splits).toEqual([{ oldRef: "944349", choices: [{ pointId: "1732423", newRef: "1050036" }] }]);
  });

  it("should send no split entry for a manual split without point choices", () => {
    const request = acceptedRequestOf(NO_KEYS, [], [], [{ oldRef: "944349", newRefs: ["1050036", "1050037"] }]);

    expect(request.splits).toEqual([]);
  });

  it("should not repeat a split that is already accepted", () => {
    const request = acceptedRequestOf(
      { ...NO_KEYS, splits: ["944349"] },
      [{ oldRef: "944349", pointId: "1732423", newRef: "1050036" }],
      [],
      [{ oldRef: "944349", newRefs: ["1050036", "1050037"] }]
    );

    expect(request.splits).toHaveLength(1);
  });
});

describe("an acceptance carried over a re-analysis", () => {
  const accepted = { analysisKey: "old", splits: ["944349"], plainRemovals: ["5"], merges: ["6"], twinRemovals: ["7"], pointChoices: [{ oldRef: "944349", pointId: "1", newRef: "9" }] };

  it("should keep the accepted splits and point choices only, for the next analysis", () => {
    const carried = carriedAcceptanceOf(accepted);

    expect(acceptKeysOf(carried, "new").splits).toEqual(["944349"]);
    expect(acceptKeysOf(carried, "new").plainRemovals).toEqual([]);
    expect(pointChoicesOf(carried, "new")).toEqual(accepted.pointChoices);
  });

  it("should carry nothing when nothing was decided", () => {
    expect(carriedAcceptanceOf({ ...accepted, splits: [], pointChoices: [] })).toBeNull();
    expect(carriedAcceptanceOf(null)).toBeNull();
  });
});
