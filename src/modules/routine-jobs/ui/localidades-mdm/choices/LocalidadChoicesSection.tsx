"use client";

import React, { useMemo, useState } from "react";
import type { Geometry } from "geojson";
import { Loader2 } from "lucide-react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { Button } from "@/ui-kit/components/ui/Button";
import { AlertType, ButtonVariant } from "@/ui-kit/types/ui";
import type { LocalidadCandidate } from "../../../jobs/localidades-mdm/types";
import type { LocalidadChoiceDrafts } from "../localidadesMdmWizardState";
import {
  LOCALIDADES_CHOICES_HINT,
  LOCALIDADES_CHOICES_LOADING,
  LOCALIDADES_CHOICES_NONE,
  LOCALIDADES_CHOICES_ALL_DEPARTMENTS,
  LOCALIDADES_CHOICES_CONNECTION_NOTE,
  LOCALIDADES_CHOICES_LIST_LABEL,
  LOCALIDADES_CHOICES_RETRY,
  LOCALIDADES_CHOICES_TITLE,
} from "../localidadesMdmTexts";
import { candidateOptionsOf } from "./choiceOptions";
import { LocalidadCandidateMapModal, type CandidateRef } from "./LocalidadCandidateMapModal";
import { LocalidadChoiceRow } from "./LocalidadChoiceRow";
import type { LocalidadCandidatesState } from "./useLocalidadCandidates";
import styles from "./LocalidadChoices.module.css";

export interface LocalidadChoicesSectionProps {
  /** The connection password is typed on the connection step; without it the places cannot be read. */
  passwordMissing: boolean;
  candidatesState: LocalidadCandidatesState;
  choices: LocalidadChoiceDrafts;
  onChoose: (code: string, candidate: LocalidadCandidate) => void;
  onClear: (code: string) => void;
  fetchGeometry: (candidate: CandidateRef) => Promise<Geometry>;
}

const countLineOf = (total: number, chosen: number): string =>
  `${total} ${total === 1 ? "localidad sin geometría" : "localidades sin geometría"} · ${chosen} ${chosen === 1 ? "elegida" : "elegidas"}`;

function ChoicesBody({
  passwordMissing,
  candidatesState,
  choices,
  onChoose,
  onClear,
  onShowMap,
  allDepartments,
}: Omit<LocalidadChoicesSectionProps, "fetchGeometry"> & {
  onShowMap: (candidate: LocalidadCandidate) => void;
  allDepartments: boolean;
}) {
  const rows = useMemo(
    () =>
      candidatesState.eligible.map((locality) => {
        const { options, candidateByName, nameOf } = candidateOptionsOf(locality, candidatesState.candidates, allDepartments);
        return { locality, options, candidateByName, nameOf, noneInDepartment: options.length === 0 && !allDepartments };
      }),
    [candidatesState.eligible, candidatesState.candidates, allDepartments]
  );
  if (passwordMissing) return <p className={styles.hint}>{LOCALIDADES_CHOICES_CONNECTION_NOTE}</p>;
  if (candidatesState.loading) {
    return (
      <div className={styles.loading} role="status" aria-live="polite">
        <Loader2 size={18} className={styles.spin} aria-hidden="true" />
        <span>{LOCALIDADES_CHOICES_LOADING}</span>
      </div>
    );
  }
  if (candidatesState.error !== null) {
    return (
      <div className={styles.stateRow}>
        <AlertMessage type={AlertType.ERROR} text={candidatesState.error} />
        <Button variant={ButtonVariant.SECONDARY} onClick={candidatesState.retry}>{LOCALIDADES_CHOICES_RETRY}</Button>
      </div>
    );
  }
  if (candidatesState.eligible.length === 0) return <p className={styles.hint}>{LOCALIDADES_CHOICES_NONE}</p>;
  const chosenCount = candidatesState.eligible.filter((locality) => choices[locality.code] !== undefined).length;
  return (
    <>
      <p className={styles.count}>{countLineOf(candidatesState.eligible.length, chosenCount)}</p>
      <div className={styles.scroller} role="region" aria-label={LOCALIDADES_CHOICES_LIST_LABEL} tabIndex={0}>
        <ul className={styles.list}>
          {rows.map(({ locality, options, candidateByName, nameOf, noneInDepartment }) => {
            const chosen = choices[locality.code];
            return (
              <LocalidadChoiceRow
                key={locality.code}
                locality={locality}
                options={options}
                candidateByName={candidateByName}
                noneInDepartment={noneInDepartment}
                chosen={chosen}
                selectedName={chosen === undefined ? undefined : nameOf(chosen)}
                onChoose={(candidate) => onChoose(locality.code, candidate)}
                onClear={() => onClear(locality.code)}
                onShowMap={onShowMap}
              />
            );
          })}
        </ul>
      </div>
    </>
  );
}

/** Revisar of the unmapped stage: one searchable picker per locality without a code, and the map of a chosen shape. */
export function LocalidadChoicesSection(props: LocalidadChoicesSectionProps) {
  const [mapped, setMapped] = useState<LocalidadCandidate | null>(null);
  const [allDepartments, setAllDepartments] = useState(false);
  return (
    <section className={styles.section} aria-busy={props.candidatesState.loading}>
      <h3 className={styles.title}>{LOCALIDADES_CHOICES_TITLE}</h3>
      <p className={styles.hint}>{LOCALIDADES_CHOICES_HINT}</p>
      <label className={styles.checkRow}>
        <input type="checkbox" checked={allDepartments} onChange={(event) => setAllDepartments(event.target.checked)} />
        <span>{LOCALIDADES_CHOICES_ALL_DEPARTMENTS}</span>
      </label>
      <ChoicesBody {...props} allDepartments={allDepartments} onShowMap={setMapped} />
      {mapped !== null && (
        <LocalidadCandidateMapModal candidate={mapped} fetchGeometry={props.fetchGeometry} onClose={() => setMapped(null)} />
      )}
    </section>
  );
}
