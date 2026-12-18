"use client";

import React from "react";
import { MapPin, X } from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "@/ui-kit/components/SearchableSelect";
import type { LocalidadCandidate, LocalidadNameRef } from "../../../jobs/localidades-mdm/types";
import { ShowOnMapButton } from "../../shared/map/ShowOnMapButton";
import {
  LOCALIDADES_CHOICE_CLEAR_LABEL,
  LOCALIDADES_CHOICE_EMPTY_DEPARTMENT,
  LOCALIDADES_CHOICE_MAP_LABEL,
  LOCALIDADES_CHOICE_PLACEHOLDER,
} from "../localidadesMdmTexts";
import { candidateLabelOf } from "./choiceOptions";
import styles from "./LocalidadChoices.module.css";

const ICON_SIZE = 14;
const NO_DATA = "sin dato";
const NO_OP = () => undefined;

export interface LocalidadChoiceRowProps {
  locality: LocalidadNameRef;
  options: readonly SearchableSelectOption[];
  candidateByName: ReadonlyMap<string, LocalidadCandidate>;
  noneInDepartment: boolean;
  chosen: LocalidadCandidate | undefined;
  selectedName: string | undefined;
  onChoose: (candidate: LocalidadCandidate) => void;
  onClear: () => void;
  onShowMap: (candidate: LocalidadCandidate) => void;
}

/** One locality without a code: its searchable picker, and the shape and clearing of the choice once made. */
export function LocalidadChoiceRow({
  locality,
  options,
  candidateByName,
  noneInDepartment,
  chosen,
  selectedName,
  onChoose,
  onClear,
  onShowMap,
}: LocalidadChoiceRowProps) {
  const handleSelect = (name: string) => {
    const candidate = candidateByName.get(name);
    if (candidate !== undefined) onChoose(candidate);
  };
  return (
    <li className={styles.row}>
      <div className={styles.line}>
        <div className={styles.locality}>
          <span className={styles.localityCode}>{locality.code}</span>
          <span>{locality.name ?? NO_DATA}</span>
        </div>
        <div className={styles.picker}>
          <SearchableSelect
            label={`Código para ${locality.code}`}
            icon={MapPin}
            value={chosen === undefined ? "" : candidateLabelOf(chosen)}
            selectedName={selectedName}
            placeholder={LOCALIDADES_CHOICE_PLACEHOLDER}
            options={options}
            onOpenChange={NO_OP}
            onSelect={handleSelect}
          />
        </div>
        <div className={styles.rowActions}>
          {chosen !== undefined && <ShowOnMapButton label={LOCALIDADES_CHOICE_MAP_LABEL} onShow={() => onShowMap(chosen)} />}
          {chosen !== undefined && (
            <button type="button" className={styles.clearButton} onClick={onClear} aria-label={LOCALIDADES_CHOICE_CLEAR_LABEL} title={LOCALIDADES_CHOICE_CLEAR_LABEL}>
              <X size={ICON_SIZE} />
            </button>
          )}
        </div>
      </div>
      {noneInDepartment && <p className={styles.note}>{LOCALIDADES_CHOICE_EMPTY_DEPARTMENT}</p>}
    </li>
  );
}
