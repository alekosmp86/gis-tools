import { describe, expect, it } from "vitest";
import { acceptedRequestOf, acceptKeysOf, carriedAcceptanceOf, pointChoicesOf } from "@/modules/routine-jobs/ui/ejes-ide/ejesAccept";
import { initialEjesWizardStateFor, pointChoicesOfState, type EjesWizardState } from "@/modules/routine-jobs/ui/ejes-ide/ejesIdeWizardState";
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

const snapshotWith = (splits: readonly EjesSplitRow[]): EjesRunSnapshot =>
  ({
    phase: RunPhase.DONE,
    jobId: JOB_ID,
    plan: { dryRun: true, ejesStaging: "stg.ejes", analysisKey: ANALYSIS_KEY },
    job: { result: { splits } },
  }) as unknown as EjesRunSnapshot;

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

  it("should keep every point choice when the split list is at its limit", () => {
    const fullList = Array.from({ length: DETAIL_LIST_LIMIT }, (_, index) => splitRow({ oldRef: `o${index}`, reviewPoints: 0 }));

    const kept = pointChoicesOfState(stateWithChoices([VALID_CHOICE]), snapshotWith(fullList));

    expect(kept).toEqual([VALID_CHOICE]);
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
