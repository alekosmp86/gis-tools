import { describe, expect, it } from "vitest";
import { acceptedRequestOf } from "@/modules/routine-jobs/ui/ejes-ide/ejesAccept";
import {
  acceptKeysOfState,
  carriedAcceptanceOfState,
  ejesWizardReducer,
  initialEjesWizardStateFor,
  pointChoicesOfState,
  renameChoicesOfState,
  resultKeyOf,
  type EjesWizardState,
} from "@/modules/routine-jobs/ui/ejes-ide/ejesIdeWizardState";
import type { EjesRunSnapshot } from "@/modules/routine-jobs/ui/ejes-ide/shared/ejesIdeRunStore";
import { RunPhase } from "@/modules/routine-jobs/ui/shared/jobRunStore";
import { DETAIL_LIST_LIMIT } from "@/modules/routine-jobs/jobs/shared/limits";
import type { EjesSplitRow } from "@/modules/routine-jobs/jobs/ejes-ide/types";
import { EJES_SKIP_REASON } from "@/modules/routine-jobs/jobs/ejes-ide/constants";

const NO_KEYS = { splits: [], plainRemovals: [], merges: [], twinRemovals: [] };

const JOB_ID = "job-1";
const ANALYSIS_KEY = "key-1";
const RESULT_KEY = JSON.stringify([ANALYSIS_KEY, JOB_ID]);

const splitRow = (overrides: Partial<EjesSplitRow> = {}): EjesSplitRow => ({
  oldRef: "944349",
  idcalle: null,
  newRefs: ["1050036", "1050037"],
  points: 2,
  refPoints: 2,
  autoPoints: 0,
  reviewPoints: 1,
  noGeometryPoints: 0,
  farPoints: 0,
  heldReason: null,
  manual: true,
  incompleteReview: false,
  coverage: null,
  oldLength: null,
  newLength: null,
  outsideLength: null,
  ...overrides,
});

const snapshotWith = (splits: readonly EjesSplitRow[]): EjesRunSnapshot => resultOf(ANALYSIS_KEY, JOB_ID, { splits });

function resultOf(analysisKey: string, jobId: string, result: Record<string, unknown>): EjesRunSnapshot {
  return {
    phase: RunPhase.DONE,
    jobId,
    plan: { dryRun: true, ejesStaging: "stg.ejes", analysisKey },
    job: { result: { splits: [], merges: [], plainRemovals: [], geoTwins: [], renamedStreets: [], fingerprint: { rows: 1, digest: "d1" }, ...result } },
  } as unknown as EjesRunSnapshot;
}

const stateWithChoices = (pointChoices: { oldRef: string; pointId: string; newRef: string }[]): EjesWizardState => ({
  ...initialEjesWizardStateFor({ phase: RunPhase.IDLE }),
  acceptance: { analysisKey: RESULT_KEY, splits: [], plainRemovals: [], merges: [], twinRemovals: [], pointChoices },
});

const VALID_CHOICE = { oldRef: "944349", pointId: "1732423", newRef: "1050036" };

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

describe("pointChoicesOfState", () => {
  it("should keep a valid point choice of a listed split", () => {
    const kept = pointChoicesOfState(stateWithChoices([VALID_CHOICE]), snapshotWith([splitRow()]));

    expect(kept).toEqual([VALID_CHOICE]);
  });

  it("should drop a point choice of a split held by a rule", () => {
    const kept = pointChoicesOfState(stateWithChoices([VALID_CHOICE]), snapshotWith([splitRow({ heldReason: EJES_SKIP_REASON.REVIEW_REQUIRED })]));

    expect(kept).toEqual([]);
  });

  it("should drop a point choice of a split with no review point", () => {
    const kept = pointChoicesOfState(stateWithChoices([VALID_CHOICE]), snapshotWith([splitRow({ reviewPoints: 0 })]));

    expect(kept).toEqual([]);
  });

  it("should drop a point choice whose new section is not among the split's new sections", () => {
    const kept = pointChoicesOfState(stateWithChoices([{ ...VALID_CHOICE, newRef: "9999999" }]), snapshotWith([splitRow()]));

    expect(kept).toEqual([]);
  });

  it("should drop a point choice of a split the new analysis no longer lists", () => {
    const kept = pointChoicesOfState(stateWithChoices([VALID_CHOICE]), snapshotWith([splitRow({ oldRef: "111111" })]));

    expect(kept).toEqual([]);
  });

  it("should keep a point choice to an existing section of the split and drop one offered by neither list", () => {
    const EXISTING_CHOICE = { ...VALID_CHOICE, newRef: "1050099" };
    const STRANGER_CHOICE = { ...VALID_CHOICE, newRef: "9999999" };

    const kept = pointChoicesOfState(
      stateWithChoices([EXISTING_CHOICE, STRANGER_CHOICE]),
      snapshotWith([splitRow({ existingRefs: ["1050099"] })])
    );

    expect(kept).toEqual([EXISTING_CHOICE]);
  });

  it("should keep every point choice when the split list is at its limit", () => {
    const fullList = Array.from({ length: DETAIL_LIST_LIMIT }, (_, index) => splitRow({ oldRef: `o${index}`, reviewPoints: 0 }));

    const kept = pointChoicesOfState(stateWithChoices([VALID_CHOICE]), snapshotWith(fullList));

    expect(kept).toEqual([VALID_CHOICE]);
  });
});

describe("an acceptance carried over a re-analysis", () => {
  const MERGE = { newRef: "6", idcalle: null, oldRefs: ["1", "2"], points: 0, coverage: null, oldLength: null, newLength: null, outsideLength: null };
  const TWIN = { ref: "7", winnerRef: "3", partners: ["3"], removable: true };
  const STREET = { idcalle: "8", currentNames: "CALLE A", newName: "CALLE A", names: ["CALLE A", "CALLE B"], sections: 1, ways: 1, multiName: true };
  const shown = resultOf(ANALYSIS_KEY, JOB_ID, { merges: [MERGE], geoTwins: [TWIN], renamedStreets: [STREET] });
  const accepted: EjesWizardState = {
    ...initialEjesWizardStateFor({ phase: RunPhase.IDLE }),
    acceptance: { analysisKey: RESULT_KEY, splits: [], plainRemovals: [], merges: ["6"], twinRemovals: ["7"], renamedStreets: ["8"], pointChoices: [], renamedNames: [{ idcalle: "8", name: "CALLE B" }] },
  };
  const carried = (): EjesWizardState => ({ ...accepted, acceptance: carriedAcceptanceOfState(accepted, shown) });

  it("should keep each accept and the chosen street name that the new result still shows unchanged", () => {
    const next = resultOf("key-2", "job-2", { merges: [MERGE], geoTwins: [TWIN], renamedStreets: [STREET] });

    expect(acceptKeysOfState(carried(), next)).toMatchObject({ merges: ["6"], twinRemovals: ["7"], renamedStreets: ["8"] });
    expect(renameChoicesOfState(carried(), next)).toEqual([{ idcalle: "8", name: "CALLE B" }]);
  });

  it("should drop an accept whose row changed, and a renamed street whose chosen name is no longer offered", () => {
    const next = resultOf("key-2", "job-2", {
      merges: [{ ...MERGE, oldRefs: ["1", "9"] }],
      geoTwins: [{ ...TWIN, winnerRef: "4" }],
      renamedStreets: [{ ...STREET, names: ["CALLE A", "CALLE C"] }],
    });

    expect(acceptKeysOfState(carried(), next)).toMatchObject({ merges: [], twinRemovals: [], renamedStreets: [] });
  });

  it("should not revive a dropped renamed street when a name is chosen for it", () => {
    const next = resultOf("key-2", "job-2", { renamedStreets: [{ ...STREET, names: ["CALLE A", "CALLE C"] }] });
    const chosen = ejesWizardReducer(carried(), {
      type: "renameChoiceChanged",
      analysisKey: resultKeyOf(next),
      result: next.job?.result,
      idcalle: "8",
      name: "CALLE A",
    });

    expect(acceptKeysOfState(chosen, next).renamedStreets).toEqual([]);
  });

  it("should apply a hand accept on a new result whose staging digest changed", () => {
    const OTHER = { ...MERGE, newRef: "9", oldRefs: ["4", "5"] };
    const next = resultOf("key-2", "job-2", { merges: [MERGE, OTHER], fingerprint: { rows: 1, digest: "d2" } });
    const accepted = ejesWizardReducer(carried(), {
      type: "acceptChanged",
      analysisKey: resultKeyOf(next),
      result: next.job?.result,
      change: { list: "merges", keys: ["9"], accepted: true },
    });

    expect(acceptKeysOfState(accepted, next).merges).toEqual(["9"]);
  });

  it("should carry nothing when nothing was decided", () => {
    expect(carriedAcceptanceOfState(initialEjesWizardStateFor({ phase: RunPhase.IDLE }), shown)).toBeNull();
  });
});
