"use client";

import React, { useState } from "react";
import { FileChooserDropzone } from "@/ui-kit/components/FileChooserDropzone";
import { Button } from "@/ui-kit/components/ui/Button";
import { SelectField } from "@/ui-kit/components/ui/SelectField";
import { ButtonVariant } from "@/ui-kit/types/ui";
import { SHAPE_MATCH_CLASS, type ShapeMatch, type ShapeMatchClass } from "../../../jobs/localidades-mdm/domain/shapeMatch";
import type { ShapeDraft } from "../localidadesMdmWizardState";
import {
  LOCALIDADES_SHAPE_CLEAR_LABEL,
  LOCALIDADES_SHAPE_CLASH_NOTE,
  LOCALIDADES_SHAPE_ATTRIBUTES_HINT,
  LOCALIDADES_SHAPE_CODE_LABEL,
  LOCALIDADES_SHAPE_EMPTY_MATCHES,
  LOCALIDADES_SHAPE_DROP_SUBTITLE,
  LOCALIDADES_SHAPE_DROP_TITLE,
  LOCALIDADES_SHAPE_DROPPED_NOTE,
  LOCALIDADES_SHAPE_FILES_HINT,
  LOCALIDADES_SHAPE_FILLS_LABEL,
  LOCALIDADES_SHAPE_GROUP_TITLE,
  LOCALIDADES_SHAPE_HINT,
  LOCALIDADES_SHAPE_LABEL_PLACEHOLDER,
  LOCALIDADES_SHAPE_LABEL_REQUIRED,
  LOCALIDADES_SHAPE_NAME_LABEL,
  LOCALIDADES_SHAPE_NEEDS_ANALYSIS,
  LOCALIDADES_SHAPE_PREFIX_LABEL,
  LOCALIDADES_SHAPE_READING,
  LOCALIDADES_SHAPE_SECTION_TITLE,
  LOCALIDADES_SHAPE_SOURCE_LABEL,
  LOCALIDADES_SHAPE_UNUSABLE_NOTE,
} from "../localidadesMdmTexts";
import { readShapefileFeatures } from "./readShapefileFeatures";
import styles from "./ShapefileSection.module.css";

/** The groups in the order the list shows them; only the fills and the updates can be accepted. */
const GROUPS: ReadonlyArray<{ cls: ShapeMatchClass; title: string }> = [
  { cls: SHAPE_MATCH_CLASS.FILL, title: LOCALIDADES_SHAPE_GROUP_TITLE.fill },
  { cls: SHAPE_MATCH_CLASS.UPDATE, title: LOCALIDADES_SHAPE_GROUP_TITLE.update },
  { cls: SHAPE_MATCH_CLASS.OFFICIAL, title: LOCALIDADES_SHAPE_GROUP_TITLE.official },
  { cls: SHAPE_MATCH_CLASS.UNMATCHED, title: LOCALIDADES_SHAPE_GROUP_TITLE.unmatched },
  { cls: SHAPE_MATCH_CLASS.AMBIGUOUS, title: LOCALIDADES_SHAPE_GROUP_TITLE.ambiguous },
];

const FORMAT_BADGES = [".ZIP (SHP + DBF + PRJ)", ".SHP + .DBF + .PRJ"];
const NO_ATTRIBUTE = "";
const NO_ATTRIBUTE_LABEL = "—";

const isAcceptable = (match: ShapeMatch): boolean =>
  match.usable &&
  !match.clashes &&
  (match.cls === SHAPE_MATCH_CLASS.FILL || match.cls === SHAPE_MATCH_CLASS.UPDATE);

/** Lines accepted right now: the user's choice once made, the fills of the analysis until then. */
const effectiveAcceptedOf = (shapes: ShapeDraft, matches: readonly ShapeMatch[]): number[] =>
  shapes.decided ? shapes.accepted : matches.filter((match) => match.cls === SHAPE_MATCH_CLASS.FILL && isAcceptable(match)).map((match) => match.line);

const attributeOptionsOf = (attributes: readonly string[]) => [
  { value: NO_ATTRIBUTE, label: NO_ATTRIBUTE_LABEL },
  ...attributes.map((attribute) => ({ value: attribute, label: attribute })),
];

export interface ShapefileSectionProps {
  shapes: ShapeDraft | null;
  /** The matches of the analysis of the file on screen; empty when no analysis matches it. */
  matches: readonly ShapeMatch[];
  hasAnalysis: boolean;
  onLoaded: (draft: Pick<ShapeDraft, "fileName" | "srid" | "attributes" | "records" | "dropped">) => void;
  onPatch: (patch: Partial<Pick<ShapeDraft, "codeAttr" | "nameAttr" | "prefixAttr" | "label">>) => void;
  onAcceptSet: (lines: number[]) => void;
  onClear: () => void;
}

/** Revisar of the unmapped stage: the optional shapefile, always visible, below the picker. */
export const ShapefileSection: React.FC<ShapefileSectionProps> = ({
  shapes,
  matches,
  hasAnalysis,
  onLoaded,
  onPatch,
  onAcceptSet,
  onClear,
}) => {
  const [readError, setReadError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const chooseFiles = (files: File[]) => {
    if (files.length === 0) return;
    const chosen = files;
    setReading(true);
    readShapefileFeatures(chosen).then(
      (read) => {
        setReadError(null);
        setReading(false);
        onLoaded({ fileName: chosen[0].name, srid: read.srid, attributes: read.attributes, records: read.records, dropped: read.dropped });
      },
      (error: unknown) => {
        setReading(false);
        setReadError(error instanceof Error ? error.message : String(error));
      }
    );
  };

  const toggle = (line: number, on: boolean) => {
    if (shapes === null) return;
    const current = new Set(effectiveAcceptedOf(shapes, matches));
    if (on) current.add(line);
    else current.delete(line);
    onAcceptSet([...current]);
  };

  const fillLines = matches.filter((match) => match.cls === SHAPE_MATCH_CLASS.FILL && isAcceptable(match)).map((match) => match.line);

  return (
    <section className={styles.section} aria-busy={reading}>
      <h3 className={styles.title}>{LOCALIDADES_SHAPE_SECTION_TITLE}</h3>
      <p className={styles.hint}>{LOCALIDADES_SHAPE_HINT}</p>
      <div className={styles.card}>
        {shapes === null && !reading && (
          <>
            <FileChooserDropzone
              accept=".zip,.shp,.dbf,.prj,.cpg"
              multiple
              title={LOCALIDADES_SHAPE_DROP_TITLE}
              subtitle={LOCALIDADES_SHAPE_DROP_SUBTITLE}
              formatBadges={FORMAT_BADGES}
              onFilesChosen={chooseFiles}
            />
            <p className={styles.hint}>{LOCALIDADES_SHAPE_FILES_HINT}</p>
          </>
        )}
        {reading && <p className={styles.hint} role="status">{LOCALIDADES_SHAPE_READING}</p>}
        {readError !== null && <p role="alert" className={styles.hint}>{readError}</p>}
        {shapes !== null && (
          <>
            <div className={styles.summaryRow}>
              <span>{`${shapes.fileName}: ${shapes.records.length} formas, SRID ${shapes.srid}`}</span>
              {shapes.dropped > 0 && <span className={styles.hint}>{LOCALIDADES_SHAPE_DROPPED_NOTE(shapes.dropped)}</span>}
              <Button variant={ButtonVariant.SECONDARY} onClick={onClear}>{LOCALIDADES_SHAPE_CLEAR_LABEL}</Button>
            </div>
            <div className={styles.attributes}>
              <SelectField
                label={LOCALIDADES_SHAPE_CODE_LABEL}
                value={shapes.codeAttr ?? NO_ATTRIBUTE}
                options={attributeOptionsOf(shapes.attributes)}
                onChange={(codeAttr) => onPatch({ codeAttr: codeAttr === NO_ATTRIBUTE ? null : codeAttr })}
              />
              <SelectField
                label={LOCALIDADES_SHAPE_PREFIX_LABEL}
                value={shapes.prefixAttr ?? NO_ATTRIBUTE}
                options={attributeOptionsOf(shapes.attributes)}
                onChange={(prefixAttr) => onPatch({ prefixAttr: prefixAttr === NO_ATTRIBUTE ? null : prefixAttr })}
              />
              <SelectField
                label={LOCALIDADES_SHAPE_NAME_LABEL}
                value={shapes.nameAttr ?? NO_ATTRIBUTE}
                options={attributeOptionsOf(shapes.attributes)}
                onChange={(nameAttr) => onPatch({ nameAttr: nameAttr === NO_ATTRIBUTE ? null : nameAttr })}
              />
            </div>
            <p className={styles.hint}>{LOCALIDADES_SHAPE_ATTRIBUTES_HINT}</p>
            <label className={styles.field}>
              <span>{LOCALIDADES_SHAPE_SOURCE_LABEL}</span>
              <input
                className={styles.textInput}
                type="text"
                value={shapes.label}
                placeholder={LOCALIDADES_SHAPE_LABEL_PLACEHOLDER}
                onChange={(event) => onPatch({ label: event.target.value })}
              />
            </label>
            {shapes.label.trim() === "" && <p className={styles.hint}>{LOCALIDADES_SHAPE_LABEL_REQUIRED}</p>}
            {!hasAnalysis && <p className={styles.hint}>{LOCALIDADES_SHAPE_NEEDS_ANALYSIS}</p>}
            {hasAnalysis && matches.length === 0 && <p className={styles.hint}>{LOCALIDADES_SHAPE_EMPTY_MATCHES}</p>}
            {hasAnalysis && <MatchGroups matches={matches} accepted={new Set(effectiveAcceptedOf(shapes, matches))} onToggle={toggle} />}
            <div className={styles.actions}>
              <Button variant={ButtonVariant.SECONDARY} disabled={!hasAnalysis} onClick={() => onAcceptSet(fillLines)}>
                {LOCALIDADES_SHAPE_FILLS_LABEL}
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

interface MatchGroupsProps {
  matches: readonly ShapeMatch[];
  accepted: ReadonlySet<number>;
  onToggle: (line: number, on: boolean) => void;
}

/** The matches grouped by class, with the count of each group. Only the fills and the updates have a box. */
const MatchGroups: React.FC<MatchGroupsProps> = ({ matches, accepted, onToggle }) => (
  <div className={styles.matches}>
    {GROUPS.map((group) => {
      const members = matches.filter((match) => match.cls === group.cls);
      if (members.length === 0) return null;
      return (
        <fieldset key={group.cls} className={styles.matches}>
          <legend>{`${group.title}: ${members.length}`}</legend>
          {members.map((match) => (
            <MatchRow key={match.line} match={match} checked={accepted.has(match.line) && isAcceptable(match)} onToggle={onToggle} />
          ))}
        </fieldset>
      );
    })}
  </div>
);

interface MatchRowProps {
  match: ShapeMatch;
  checked: boolean;
  onToggle: (line: number, on: boolean) => void;
}

const MatchRow: React.FC<MatchRowProps> = ({ match, checked, onToggle }) => {
  const notes = [match.clashes ? LOCALIDADES_SHAPE_CLASH_NOTE : null, match.usable ? null : LOCALIDADES_SHAPE_UNUSABLE_NOTE];
  const label = `${match.code ?? match.featureName ?? `línea ${match.line}`}${notes.filter(Boolean).map((note) => ` (${note})`).join("")}`;
  return (
    <label className={styles.checkRow}>
      <input
        type="checkbox"
        disabled={!isAcceptable(match)}
        checked={checked}
        onChange={(event) => onToggle(match.line, event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
};
