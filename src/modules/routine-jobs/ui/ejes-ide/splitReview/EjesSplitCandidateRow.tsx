"use client";

import React from "react";
import type { EjesSplitPointCandidate } from "../../../jobs/ejes-ide/types";
import { EJES_CANDIDATE_KIND } from "../../../jobs/ejes-ide/constants";
import { EJES_SPLIT_REVIEW_TEXT } from "./ejesSplitReviewTexts";
import { candidateNameOf } from "./ejesSplitReviewView";
import styles from "./EjesSplitReview.module.css";

export interface EjesSplitCandidateRowProps {
  candidate: EjesSplitPointCandidate;
  chosen: boolean;
  /** Only one row of the group takes the Tab stop; the arrow keys move between the others. */
  tabStop: boolean;
  disabled: boolean;
  rowRef: React.Ref<HTMLButtonElement>;
  onToggle: () => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}

const distanceTextOf = (distance: number | null): string =>
  distance === null ? EJES_SPLIT_REVIEW_TEXT.NO_DISTANCE : EJES_SPLIT_REVIEW_TEXT.DISTANCE_TEXT(distance);

const classesOf = (...classes: (string | false)[]): string => classes.filter(Boolean).join(" ");

/** One piece the point could go to, as a radio of its group: choosing it again clears the choice. */
export const EjesSplitCandidateRow: React.FC<EjesSplitCandidateRowProps> = ({
  candidate,
  chosen,
  tabStop,
  disabled,
  rowRef,
  onToggle,
  onKeyDown,
}) => (
  <button
    ref={rowRef}
    type="button"
    role="radio"
    aria-checked={chosen}
    tabIndex={tabStop ? 0 : -1}
    disabled={disabled}
    className={classesOf(styles.candidate, chosen && styles.candidateChosen)}
    onClick={onToggle}
    onKeyDown={onKeyDown}
  >
    <span className={classesOf(styles.radioMark, chosen && styles.radioMarkChosen)} aria-hidden="true" />
    <span className={styles.candidateBody}>
      <span className={styles.candidateTitle}>
        <span className={styles.candidateName}>{candidateNameOf(candidate.kind, candidate.newRef)}</span>
        {candidate.isSuggestion && <span className={styles.tag}>{EJES_SPLIT_REVIEW_TEXT.SUGGESTED}</span>}
      </span>
      <span className={styles.candidateDistance}>{distanceTextOf(candidate.distance)}</span>
      {candidate.kind === EJES_CANDIDATE_KIND.EXISTING && <span className={styles.candidateNote}>{EJES_SPLIT_REVIEW_TEXT.EXISTING_NOTE}</span>}
    </span>
  </button>
);
