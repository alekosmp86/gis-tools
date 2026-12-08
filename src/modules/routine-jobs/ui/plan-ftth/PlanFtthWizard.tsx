"use client";

import React, { useReducer, useState, useSyncExternalStore } from "react";
import { WizardOrchestrator } from "@/ui-kit/components/WizardOrchestrator";
import type { WizardStepDef } from "@/ui-kit/types/ui";
import type { ConnectionField } from "../shared/wizardConnection";
import { getPlanFtthRunStore, type PlanFtthRunSnapshot, type PlanFtthRunStore } from "../shared/planFtthRunStore";
import { changedConnectionFields } from "../shared/connectionProfiles";
import type { PlanFtthStartRequest } from "../shared/clientTypes";
import { RunPhase } from "../shared/jobRunStore";
import { kmlProblemOf } from "./planFtthFile";
import { useConnectionProfiles } from "../shared/useConnectionProfiles";
import { useElapsedTick } from "../shared/useElapsedTick";
import { ConnectionStep } from "../shared/steps/ConnectionStep";
import {
  blockingReason,
  canAnalyzeNow,
  canLoadNow,
  initialPlanFtthWizardStateFor,
  planFtthTableNameOf,
  planFtthWizardReducer,
  PlanFtthStep,
  runBlockedReason,
  toPlanFtthStartRequest,
} from "./planFtthWizardState";
import { buildPlanFtthWizardSteps, planFtthStepIdOf, planFtthStepOfId } from "./planFtthWizardSteps";
import { PLAN_FTTH_MESSAGES } from "./planFtthTexts";
import { PlanFtthFileStep } from "./steps/PlanFtthFileStep";
import { PlanFtthSchemaField } from "./steps/PlanFtthSchemaField";
import { PlanFtthResultStep } from "./steps/PlanFtthResultStep";
import { PlanFtthReviewStep } from "./steps/PlanFtthReviewStep";
import { PlanFtthRunStep } from "./steps/PlanFtthRunStep";

const IDLE_SNAPSHOT: PlanFtthRunSnapshot = { phase: RunPhase.IDLE };
const FIRST_STEP_ID = planFtthStepIdOf(PlanFtthStep.CONNECTION);
const REVIEW_STEP_ID = planFtthStepIdOf(PlanFtthStep.REVIEW);
const ANALYZE = { dryRun: true };
const LOAD = { dryRun: false };
const getIdleSnapshot = (): PlanFtthRunSnapshot => IDLE_SNAPSHOT;

export const PlanFtthWizard: React.FC = () => {
  const [runStore] = useState<PlanFtthRunStore>(getPlanFtthRunStore);
  const [state, dispatch] = useReducer(planFtthWizardReducer, runStore, (store: PlanFtthRunStore) =>
    initialPlanFtthWizardStateFor(store.getSnapshot())
  );
  const snapshot = useSyncExternalStore(runStore.subscribe, runStore.getSnapshot, getIdleSnapshot);
  const {
    profiles,
    activeProfileId,
    selectProfile: pickProfile,
    saveProfile: saveConnectionProfile,
    deleteProfile,
  } = useConnectionProfiles();

  const isRunActive = snapshot.phase === RunPhase.STARTING || snapshot.phase === RunPhase.RUNNING;
  const nowMs = useElapsedTick(isRunActive);
  const { connection } = state;

  const changeConnectionField = (field: ConnectionField, value: string) => {
    dispatch({ type: "connectionChanged", field, value });
  };

  const selectProfile = (profileId: string) => {
    const config = pickProfile(profileId);
    if (config === null) return;
    for (const field of changedConnectionFields(connection, config)) changeConnectionField(field, config[field]);
  };

  const chooseFile = (file: File) => {
    const problem = kmlProblemOf(file);
    if (problem !== null) {
      dispatch({ type: "fileRejected", message: problem });
      return;
    }
    void file.text().then(
      (kml) => dispatch({ type: "fileRead", name: file.name, kml }),
      () => dispatch({ type: "fileRejected", message: PLAN_FTTH_MESSAGES.readFailed })
    );
  };

  const startRun = (request: PlanFtthStartRequest) => {
    void runStore.start(request);
    dispatch({ type: "runStarted" });
  };

  const newRun = () => {
    runStore.reset();
    dispatch({ type: "reset" });
  };

  const renderCurrentStep = (): React.ReactNode => {
    switch (state.step) {
      case PlanFtthStep.CONNECTION:
        return (
          <ConnectionStep
            connection={state.connection}
            profiles={profiles}
            activeProfileId={activeProfileId}
            onFieldChange={changeConnectionField}
            onSelectProfile={selectProfile}
            onSaveProfile={(name) => saveConnectionProfile(name, connection)}
            onDeleteProfile={deleteProfile}
            blockingReason={blockingReason(state)}
            extraField={
              <PlanFtthSchemaField
                connection={state.connection}
                schema={state.schema}
                onSchemaChange={(schema) => dispatch({ type: "schemaChanged", schema })}
              />
            }
          />
        );
      case PlanFtthStep.FILE:
        return (
          <PlanFtthFileStep
            fileName={state.file?.name ?? null}
            fileError={state.fileError}
            year={state.year}
            tableName={planFtthTableNameOf(state)}
            blockingReason={blockingReason(state)}
            onFileChosen={chooseFile}
            onYearChange={(year) => dispatch({ type: "yearChanged", year })}
          />
        );
      case PlanFtthStep.REVIEW:
        return (
          <PlanFtthReviewStep
            request={toPlanFtthStartRequest(state, ANALYZE)}
            fileName={state.file?.name ?? ""}
            acknowledged={state.confirmation.acknowledged}
            canAnalyze={canAnalyzeNow(state)}
            canLoad={canLoadNow(state)}
            busy={isRunActive}
            runBlockedReason={runBlockedReason(state)}
            onConfirmationChange={(patch) => dispatch({ type: "confirmationChanged", patch })}
            onAnalyze={() => {
              if (canAnalyzeNow(state)) startRun(toPlanFtthStartRequest(state, ANALYZE));
            }}
            onLoad={() => {
              if (canLoadNow(state)) startRun(toPlanFtthStartRequest(state, LOAD));
            }}
          />
        );
      case PlanFtthStep.RUN:
        return (
          <PlanFtthRunStep
            snapshot={snapshot}
            nowMs={nowMs}
            onOpenReport={() => dispatch({ type: "goTo", step: PlanFtthStep.RESULT })}
          />
        );
      case PlanFtthStep.RESULT:
        return (
          <PlanFtthResultStep
            snapshot={snapshot}
            onNewRun={newRun}
            onBackToReview={() => dispatch({ type: "goTo", step: PlanFtthStep.REVIEW })}
          />
        );
    }
  };

  const currentId = planFtthStepIdOf(state.step);
  const content = renderCurrentStep();

  const steps: WizardStepDef[] = buildPlanFtthWizardSteps(state).map((def) => ({
    ...def,
    content: def.id === currentId ? content : null,
    onNext: def.id >= FIRST_STEP_ID && def.id < REVIEW_STEP_ID ? () => dispatch({ type: "next" }) : undefined,
    onBack: def.id > FIRST_STEP_ID && def.id <= REVIEW_STEP_ID ? () => dispatch({ type: "back" }) : undefined,
  }));

  return (
    <WizardOrchestrator
      steps={steps}
      currentStep={currentId}
      onStepClick={(id) => dispatch({ type: "goTo", step: planFtthStepOfId(id) })}
    />
  );
};
