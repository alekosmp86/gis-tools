import { describe, expect, it } from "vitest";
import { MANUAL_SPLIT_REASON } from "@/modules/routine-jobs/jobs/ejes-ide/constants";
import type { EjesResult } from "@/modules/routine-jobs/jobs/ejes-ide/types";
import type { EjesRunSnapshot } from "@/modules/routine-jobs/ui/ejes-ide/shared/ejesIdeRunStore";
import { initialEjesWizardStateFor, loadBlockedReasonOf } from "@/modules/routine-jobs/ui/ejes-ide/ejesIdeWizardState";
import { RunPhase } from "@/modules/routine-jobs/ui/shared/jobRunStore";

const TEXT = {
  [MANUAL_SPLIT_REASON.NOT_REMOVED]: "el tramo viejo no se quita: sigue en el archivo o se renumera",
  [MANUAL_SPLIT_REASON.PIECE_CHANGED]: "alguna pieza ya está en carto con otra geometría",
  [MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE]: "alguna pieza no está disponible: no es nueva, tiene varias copias o se renumera",
};

const idleState = () => initialEjesWizardStateFor({ phase: RunPhase.IDLE } as EjesRunSnapshot);

/** A finished dry run whose result lists the given ignored manual splits and no blocker. */
const snapshotWithIgnored = (ignored: Array<{ oldRef: string; reason: string }>, blockers: string[] = []): EjesRunSnapshot =>
  ({
    phase: RunPhase.DONE,
    job: {
      state: "DONE",
      result: {
        blockers,
        counts: { manualSplitsIgnored: ignored.length },
        manualSplitsIgnored: ignored,
      } as unknown as EjesResult,
    },
    plan: { dryRun: true, ejesStaging: "x.y", analysisKey: "key" },
  }) as unknown as EjesRunSnapshot;

describe("ejes-ide manual split ignored banner (loadBlockedReasonOf)", () => {
  it("should name the piece_changed reason in the banner when a manual split is ignored for a piece changed in carto", () => {
    const snapshot = snapshotWithIgnored([{ oldRef: "961003", reason: MANUAL_SPLIT_REASON.PIECE_CHANGED }]);

    const message = loadBlockedReasonOf(idleState(), snapshot);

    expect(message).toBe(
      `1 división(es) manual(es) se ignoraron: 961003 (${TEXT[MANUAL_SPLIT_REASON.PIECE_CHANGED]}). Quítelas o corríjalas y analice de nuevo.`
    );
  });

  it("should keep the not_removed and piece_unavailable reasons in the banner beside piece_changed", () => {
    const snapshot = snapshotWithIgnored([
      { oldRef: "100", reason: MANUAL_SPLIT_REASON.NOT_REMOVED },
      { oldRef: "200", reason: MANUAL_SPLIT_REASON.PIECE_CHANGED },
      { oldRef: "300", reason: MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE },
    ]);

    const message = loadBlockedReasonOf(idleState(), snapshot);

    expect(message).toBe(
      `3 división(es) manual(es) se ignoraron: 100 (${TEXT[MANUAL_SPLIT_REASON.NOT_REMOVED]}), 200 (${TEXT[MANUAL_SPLIT_REASON.PIECE_CHANGED]}), 300 (${TEXT[MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE]}). Quítelas o corríjalas y analice de nuevo.`
    );
  });

  it("should report the blockers before the ignored manual splits when the analysis has a blocker", () => {
    const snapshot = snapshotWithIgnored([{ oldRef: "961003", reason: MANUAL_SPLIT_REASON.PIECE_CHANGED }], ["bloqueo"]);

    expect(loadBlockedReasonOf(idleState(), snapshot)).toBe("El análisis tiene bloqueos: revise la lista de bloqueos del informe.");
  });
});
