"use client";

import React from "react";
import { ArrowLeft, Unplug } from "lucide-react";
import { Button } from "@/ui-kit/components/ui/Button";
import { ButtonVariant } from "@/ui-kit/types/ui";
import { LOCALIDADES_MDM_STAGE, type LocalidadesMdmStage } from "../../jobs/localidades-mdm/constants";
import type { ClientConnection } from "../shared/clientTypes";
import styles from "./LocalidadesMdm.module.css";
import {
  LOCALIDADES_BACK_BLOCKED_NOTE,
  LOCALIDADES_BACK_TO_STAGES_LABEL,
  LOCALIDADES_CHANGE_CONNECTION_LABEL,
  LOCALIDADES_CONNECTED_TO,
  LOCALIDADES_OPEN_STAGE_LABEL,
  LOCALIDADES_RUN_IN_PROGRESS_NOTE,
  LOCALIDADES_STAGE_CATALOG_DESCRIPTION,
  LOCALIDADES_STAGE_CATALOG_LABEL,
  LOCALIDADES_STAGE_UNMAPPED_DESCRIPTION,
  LOCALIDADES_STAGE_UNMAPPED_LABEL,
  LOCALIDADES_STAGES_HINT,
  LOCALIDADES_STAGES_TITLE,
} from "./localidadesMdmTexts";

const ICON_SIZE = 15;
const BUSY_NOTE_ID = "localidades-busy-note";

const STAGE_CARDS: ReadonlyArray<{ stage: LocalidadesMdmStage; title: string; description: string }> = [
  { stage: LOCALIDADES_MDM_STAGE.CATALOG, title: LOCALIDADES_STAGE_CATALOG_LABEL, description: LOCALIDADES_STAGE_CATALOG_DESCRIPTION },
  { stage: LOCALIDADES_MDM_STAGE.UNMAPPED, title: LOCALIDADES_STAGE_UNMAPPED_LABEL, description: LOCALIDADES_STAGE_UNMAPPED_DESCRIPTION },
];

const stageTitleOf = (stage: LocalidadesMdmStage): string =>
  stage === LOCALIDADES_MDM_STAGE.CATALOG ? LOCALIDADES_STAGE_CATALOG_LABEL : LOCALIDADES_STAGE_UNMAPPED_LABEL;

export interface StageListProps {
  connection: ClientConnection;
  /** The stage whose run is still in progress, if any: the list says so instead of hiding it. */
  runningStage: LocalidadesMdmStage | null;
  onOpen: (stage: LocalidadesMdmStage) => void;
  onChangeConnection: () => void;
}

/** The connection once made, and one card per stage. */
export const StageList: React.FC<StageListProps> = ({ connection, runningStage, onOpen, onChangeConnection }) => (
  <div className={styles.stack}>
    <div className={styles.summaryRow}>
      <p className={styles.hint}>{LOCALIDADES_CONNECTED_TO(connection.host, connection.port, connection.db_name, connection.user)}</p>
      <Button variant={ButtonVariant.SECONDARY} onClick={onChangeConnection} disabled={runningStage !== null}>
        <Unplug size={ICON_SIZE} />
        <span>{LOCALIDADES_CHANGE_CONNECTION_LABEL}</span>
      </Button>
    </div>
    <section className={styles.stack} aria-labelledby="localidades-stages-title">
      <h3 id="localidades-stages-title" className={styles.sectionTitle}>
        {LOCALIDADES_STAGES_TITLE}
      </h3>
      <p className={styles.hint}>{LOCALIDADES_STAGES_HINT}</p>
      {runningStage !== null && <p className={styles.hint}>{`${LOCALIDADES_RUN_IN_PROGRESS_NOTE} ${stageTitleOf(runningStage)}`}</p>}
      <ol className={styles.stageList}>
        {STAGE_CARDS.map((card, index) => (
          <li key={card.stage} className={styles.stageRow}>
            <span className={styles.stageNumber}>{index + 1}</span>
            <div className={styles.stageText}>
              <h4 className={styles.stageTitle}>{card.title}</h4>
              <p className={styles.stageDescription}>{card.description}</p>
            </div>
            <Button variant={ButtonVariant.SECONDARY} aria-label={`${LOCALIDADES_OPEN_STAGE_LABEL} ${card.title}`} onClick={() => onOpen(card.stage)}>
              <span>{LOCALIDADES_OPEN_STAGE_LABEL}</span>
            </Button>
          </li>
        ))}
      </ol>
    </section>
  </div>
);

export interface StageHeaderProps {
  stage: LocalidadesMdmStage;
  busy: boolean;
  onBack: () => void;
}

/** The title of the opened stage on the left, and the way back to the list on the right (disabled while a run is active). */
export const StageHeader: React.FC<StageHeaderProps> = ({ stage, busy, onBack }) => (
  <div className={styles.stack}>
    <div className={styles.summaryRow}>
      <h3 className={styles.sectionTitle}>{stageTitleOf(stage)}</h3>
      <Button variant={ButtonVariant.SECONDARY} isDisabled={busy} aria-describedby={busy ? BUSY_NOTE_ID : undefined} onClick={onBack}>
        <ArrowLeft size={ICON_SIZE} />
        <span>{LOCALIDADES_BACK_TO_STAGES_LABEL}</span>
      </Button>
    </div>
    {busy && (
      <p id={BUSY_NOTE_ID} className={styles.hint}>
        {LOCALIDADES_BACK_BLOCKED_NOTE}
      </p>
    )}
  </div>
);
