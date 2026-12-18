"use client";

import React from "react";
import { Button } from "@/ui-kit/components/ui/Button";
import type { ClientConnection } from "../shared/clientTypes";
import type { ConnectionField } from "../shared/wizardConnection";
import { ConnectionStep } from "../shared/steps/ConnectionStep";
import styles from "./LocalidadesMdm.module.css";
import { LOCALIDADES_CONNECTION_DESCRIPTION, LOCALIDADES_CONNECTION_TITLE, LOCALIDADES_CONTINUE_LABEL } from "./localidadesMdmTexts";

export interface ConnectionScreenProps {
  connection: ClientConnection;
  profiles: React.ComponentProps<typeof ConnectionStep>["profiles"];
  activeProfileId: string;
  blockingReason: string | null;
  onFieldChange: (field: ConnectionField, value: string) => void;
  onSelectProfile: (profileId: string) => void;
  onSaveProfile: (name: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onContinue: () => void;
}

/** The connection made once: the stages open only after "Continuar a las etapas" with a password typed. */
export const ConnectionScreen: React.FC<ConnectionScreenProps> = ({ blockingReason, onContinue, ...props }) => {
  const continueBlocked = blockingReason !== null || props.connection.password === "";
  return (
    <section className={styles.stack} aria-labelledby="localidades-connection-title">
      <h3 id="localidades-connection-title" className={styles.sectionTitle}>
        {LOCALIDADES_CONNECTION_TITLE}
      </h3>
      <p className={styles.hint}>{LOCALIDADES_CONNECTION_DESCRIPTION}</p>
      <ConnectionStep {...props} blockingReason={blockingReason} />
      <div className={styles.actions}>
        <Button isDisabled={continueBlocked} onClick={onContinue}>
          <span>{LOCALIDADES_CONTINUE_LABEL}</span>
        </Button>
      </div>
    </section>
  );
};
