"use client";

import React, { useReducer, useState, useSyncExternalStore } from "react";
import type { ResolvedColumn } from "@/core/types/tableCatalog";
import type { SafeDbConfig } from "@/core/types/db";
import { WizardOrchestrator } from "@/ui-kit/components/WizardOrchestrator";
import type { WizardStepDef } from "@/ui-kit/types/ui";
import { TABLE_ROLES_BY_STAGE, type LocalidadesMdmStage, type LocalidadesMdmTableRole } from "../../jobs/localidades-mdm/constants";
import { connectionFieldInvalidatesCatalog, type ConnectionField } from "../shared/wizardConnection";
import {
  getLocalidadesMdmRunStore,
  type LocalidadesMdmRunSnapshot,
  type LocalidadesMdmRunStore,
} from "../shared/localidadesMdmRunStore";
import type { LocalidadesMdmStartRequest } from "../shared/clientTypes";
import { changedConnectionFields, trimConnection } from "../shared/connectionProfiles";
import { RunPhase } from "../shared/jobRunStore";
import { createRoutineJobsClient } from "../shared/routineJobsClient";
import { useCatalogLoader } from "../shared/useCatalogLoader";
import { useConnectionProfiles } from "../shared/useConnectionProfiles";
import { useElapsedTick } from "../shared/useElapsedTick";
import { ConnectionStep } from "../shared/steps/ConnectionStep";
import {
  blockingReason,
  canAnalyzeNow,
  canLoadNow,
  excludedLocalidadesTablesOf,
  initialLocalidadesMdmWizardStateFor,
  localidadesMdmWizardReducer,
  LocalidadesMdmStep,
  runBlockedReason,
  SOURCE_KEY,
  sourceHeadersOf,
  toLocalidadesMdmStartRequest,
  type LocalidadesMdmWizardAction,
  type LocalidadesMdmWizardState,
  type SourceKey,
} from "./localidadesMdmWizardState";
import { buildLocalidadesMdmWizardSteps, localidadesMdmStepIdOf, localidadesMdmStepOfId } from "./localidadesMdmWizardSteps";
import { LOCALIDADES_FILE_TYPE_MESSAGE, LOCALIDADES_READ_FAILED_MESSAGE } from "./localidadesMdmTexts";
import { readSpreadsheetMatrix } from "./readSpreadsheet";
import { isSpreadsheetFileName, sourceProblemOf, spreadsheetRowsOf } from "./spreadsheetRows";
import { LocalidadesMdmFilesStep } from "./steps/LocalidadesMdmFilesStep";
import { LocalidadesMdmResultStep } from "./steps/LocalidadesMdmResultStep";
import { LocalidadesMdmReviewStep } from "./steps/LocalidadesMdmReviewStep";
import { LocalidadesMdmStageField } from "./steps/LocalidadesMdmStageField";
import { LocalidadesMdmTablesStep } from "./steps/LocalidadesMdmTablesStep";

const IDLE_SNAPSHOT: LocalidadesMdmRunSnapshot = { phase: RunPhase.IDLE };
const ANALYZE = { dryRun: true };
const LOAD = { dryRun: false };
const FILE_LABEL: Record<SourceKey, string> = {
  [SOURCE_KEY.CATALOG]: "de catálogo",
  [SOURCE_KEY.MAPPING]: "de asignación",
};
const client = createRoutineJobsClient();
const getIdleSnapshot = (): LocalidadesMdmRunSnapshot => IDLE_SNAPSHOT;
const FIRST_STEP_ID = 1;

export const LocalidadesMdmWizard: React.FC = () => {
  const [runStore] = useState<LocalidadesMdmRunStore>(getLocalidadesMdmRunStore);
  const [state, dispatch] = useReducer(localidadesMdmWizardReducer, runStore, (store: LocalidadesMdmRunStore) =>
    initialLocalidadesMdmWizardStateFor(store.getSnapshot())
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
  const { loadTables, reset: resetCatalog, catalogErrorFor } = useCatalogLoader(client, connection);

  const checkColumns = (role: LocalidadesMdmTableRole, schema: string, table: string): Promise<ResolvedColumn[]> =>
    client.listColumns(trimConnection(connection), schema, table, role);

  const catalogError = catalogErrorFor(TABLE_ROLES_BY_STAGE[state.stage].map((role) => state.slots[role].schema));

  const changeConnectionField = (field: ConnectionField, value: string) => {
    dispatch({ type: "connectionChanged", field, value });
    if (connectionFieldInvalidatesCatalog(field)) resetCatalog();
  };

  const selectProfile = (profileId: string) => {
    const config: SafeDbConfig | null = pickProfile(profileId);
    if (config === null) return;
    for (const field of changedConnectionFields(connection, config)) changeConnectionField(field, config[field]);
  };

  const chooseFile = (key: SourceKey, file: File) => {
    if (!isSpreadsheetFileName(file.name)) {
      dispatch({ type: "sourceRejected", key, message: LOCALIDADES_FILE_TYPE_MESSAGE });
      return;
    }
    const headers = sourceHeadersOf(key);
    readSpreadsheetMatrix(file).then(
      (matrix) => {
        const spreadsheet = spreadsheetRowsOf(matrix, headers);
        const problem = sourceProblemOf(FILE_LABEL[key], spreadsheet, headers);
        dispatch(
          problem === null
            ? { type: "sourceRead", key, draft: { fileName: file.name, rows: spreadsheet.rows } }
            : { type: "sourceRejected", key, message: problem }
        );
      },
      () => dispatch({ type: "sourceRejected", key, message: LOCALIDADES_READ_FAILED_MESSAGE })
    );
  };

  const startRun = (request: LocalidadesMdmStartRequest) => {
    void runStore.start(request);
    dispatch({ type: "runStarted" });
  };

  const newRun = () => {
    runStore.reset();
    resetCatalog();
    dispatch({ type: "reset" });
  };

  const renderCurrentStep = (): React.ReactNode => renderStep(state, {
    profiles,
    activeProfileId,
    snapshot,
    nowMs,
    onFieldChange: changeConnectionField,
    onSelectProfile: selectProfile,
    onStageChange: (stage: LocalidadesMdmStage) => dispatch({ type: "stageChanged", stage }),
    onSaveProfile: (name: string) => saveConnectionProfile(name, connection),
    onDeleteProfile: deleteProfile,
    onChooseFile: chooseFile,
    checkColumns,
    loadTables,
    catalogError,
    dispatch,
    startRun,
    newRun,
    isRunActive,
  });

  const currentId = localidadesMdmStepIdOf(state.step, state.stage);
  const reviewId = localidadesMdmStepIdOf(LocalidadesMdmStep.REVIEW, state.stage);
  const content = renderCurrentStep();

  const steps: WizardStepDef[] = buildLocalidadesMdmWizardSteps(state).map((def) => ({
    ...def,
    content: def.id === currentId ? content : null,
    onNext: def.id >= FIRST_STEP_ID && def.id < reviewId ? () => dispatch({ type: "next" }) : undefined,
    onBack: def.id > FIRST_STEP_ID && def.id <= reviewId ? () => dispatch({ type: "back" }) : undefined,
  }));

  return (
    <WizardOrchestrator
      steps={steps}
      currentStep={currentId}
      onStepClick={(id) => dispatch({ type: "goTo", step: localidadesMdmStepOfId(id, state.stage) })}
    />
  );
};

interface StepContext {
  profiles: ReturnType<typeof useConnectionProfiles>["profiles"];
  activeProfileId: string;
  snapshot: LocalidadesMdmRunSnapshot;
  nowMs: number;
  onFieldChange: (field: ConnectionField, value: string) => void;
  onSelectProfile: (profileId: string) => void;
  onStageChange: (stage: LocalidadesMdmStage) => void;
  onSaveProfile: (name: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onChooseFile: (key: SourceKey, file: File) => void;
  checkColumns: (role: LocalidadesMdmTableRole, schema: string, table: string) => Promise<ResolvedColumn[]>;
  loadTables: Parameters<typeof LocalidadesMdmTablesStep>[0]["loadTables"];
  catalogError: string | null;
  dispatch: React.Dispatch<LocalidadesMdmWizardAction>;
  startRun: (request: LocalidadesMdmStartRequest) => void;
  newRun: () => void;
  isRunActive: boolean;
}

function renderStep(state: LocalidadesMdmWizardState, context: StepContext): React.ReactNode {
  const { dispatch } = context;
  switch (state.step) {
    case LocalidadesMdmStep.CONNECTION:
      return (
        <ConnectionStep
          connection={state.connection}
          profiles={context.profiles}
          activeProfileId={context.activeProfileId}
          onFieldChange={context.onFieldChange}
          onSelectProfile={context.onSelectProfile}
          onSaveProfile={context.onSaveProfile}
          onDeleteProfile={context.onDeleteProfile}
          blockingReason={blockingReason(state)}
          extraField={<LocalidadesMdmStageField stage={state.stage} onStageChange={context.onStageChange} />}
        />
      );
    case LocalidadesMdmStep.FILES:
      return (
        <LocalidadesMdmFilesStep
          sources={state.sources}
          blockingReason={blockingReason(state)}
          onFileChosen={context.onChooseFile}
        />
      );
    case LocalidadesMdmStep.TABLES:
      return (
        <LocalidadesMdmTablesStep
          stage={state.stage}
          slots={state.slots}
          excluded={excludedLocalidadesTablesOf(state)}
          onSchemaChange={(key, schema) => dispatch({ type: "slotSchemaChanged", key, schema })}
          onTableChange={(key, table, valid) => dispatch({ type: "slotTableChosen", key, table, valid })}
          loadTables={context.loadTables}
          checkColumns={context.checkColumns}
          blockingReason={blockingReason(state)}
          catalogError={context.catalogError}
        />
      );
    case LocalidadesMdmStep.REVIEW:
      return (
        <LocalidadesMdmReviewStep
          request={toLocalidadesMdmStartRequest(state, ANALYZE)}
          acknowledged={state.confirmation.acknowledged}
          canAnalyze={canAnalyzeNow(state)}
          canLoad={canLoadNow(state)}
          busy={context.isRunActive}
          runBlockedReason={runBlockedReason(state)}
          onConfirmationChange={(patch) => dispatch({ type: "confirmationChanged", patch })}
          onAnalyze={() => {
            if (canAnalyzeNow(state)) context.startRun(toLocalidadesMdmStartRequest(state, ANALYZE));
          }}
          onLoad={() => {
            if (canLoadNow(state)) context.startRun(toLocalidadesMdmStartRequest(state, LOAD));
          }}
        />
      );
    case LocalidadesMdmStep.RESULT:
      return (
        <LocalidadesMdmResultStep
          snapshot={context.snapshot}
          nowMs={context.nowMs}
          onNewRun={context.newRun}
          onBackToReview={() => dispatch({ type: "goTo", step: LocalidadesMdmStep.REVIEW })}
        />
      );
  }
}
