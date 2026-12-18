"use client";

import React, { useReducer, useState, useSyncExternalStore } from "react";
import type { Geometry } from "geojson";
import type { ResolvedColumn } from "@/core/types/tableCatalog";
import type { SafeDbConfig } from "@/core/types/db";
import { WizardOrchestrator } from "@/ui-kit/components/WizardOrchestrator";
import type { WizardStepDef } from "@/ui-kit/types/ui";
import {
  LOCALIDADES_MDM_STAGE,
  TABLE_ROLES_BY_STAGE,
  type LocalidadesMdmStage,
  type LocalidadesMdmTableRole,
} from "../../jobs/localidades-mdm/constants";
import { connectionBlockingReason, connectionFieldInvalidatesCatalog, type ConnectionField } from "../shared/wizardConnection";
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
import {
  blockingReason,
  candidatesRequestOf,
  canAnalyzeNow,
  canLoadNow,
  excludedLocalidadesTablesOf,
  isChoosingStep,
  localidadesMdmWizardReducer,
  LocalidadesMdmStep,
  runBlockedReason,
  SOURCE_KEY,
  sourceHeadersOf,
  toLocalidadesMdmStartRequest,
  type LocalidadesMdmWizardAction,
  type LocalidadesMdmWizardState,
  type SourceKey,
  shapeAnalysisCurrent,
  initialLocalidadesMdmWizardStateFor,
} from "./localidadesMdmWizardState";
import { LocalidadChoicesSection } from "./choices/LocalidadChoicesSection";
import { ShapefileSection } from "./shapes/ShapefileSection";
import { SHAPE_MATCH_CLASS, type ShapeMatch } from "../../jobs/localidades-mdm/domain/shapeMatch";

import type { CandidateRef } from "./choices/LocalidadCandidateMapModal";
import { useLocalidadCandidates, type LocalidadCandidatesState } from "./choices/useLocalidadCandidates";
import { buildLocalidadesMdmWizardSteps, localidadesMdmStepIdOf, localidadesMdmStepOfId } from "./localidadesMdmWizardSteps";
import { LOCALIDADES_FILE_TYPE_MESSAGE, LOCALIDADES_READ_FAILED_MESSAGE } from "./localidadesMdmTexts";
import { readSpreadsheetMatrix } from "./readSpreadsheet";
import { isSpreadsheetFileName, sourceProblemOf, spreadsheetRowsOf } from "./spreadsheetRows";
import { LocalidadesMdmFilesStep } from "./steps/LocalidadesMdmFilesStep";
import { LocalidadesMdmResultStep } from "./steps/LocalidadesMdmResultStep";
import { LocalidadesMdmReviewStep } from "./steps/LocalidadesMdmReviewStep";
import { StageHeader, StageList } from "./StageList";
import { ConnectionScreen } from "./ConnectionScreen";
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
  const [state, dispatch] = useReducer(localidadesMdmWizardReducer, runStore, (store) =>
    initialLocalidadesMdmWizardStateFor(store.getSnapshot())
  );
  const [candidateEpoch, setCandidateEpoch] = useState(0);
  const snapshot = useSyncExternalStore(runStore.subscribe, runStore.getSnapshot, getIdleSnapshot);
  const loadedJobId = snapshot.phase === RunPhase.DONE && snapshot.plan?.dryRun === false ? (snapshot.jobId ?? "") : "";
  const candidateEpochKey = `${candidateEpoch}|${loadedJobId}`;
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
  const hasPassword = state.connection.password !== "";
  const candidates = useLocalidadCandidates(
    client,
    isChoosingStep(state) && hasPassword ? candidatesRequestOf(state) : null,
    candidateEpochKey
  );
  const fetchGeometry = (candidate: CandidateRef): Promise<Geometry> =>
    client.fetchLocalidadCandidateGeometry({ ...candidatesRequestOf(state), source: candidate.source, id: candidate.id });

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
    if (!request.dryRun) dispatch({ type: "choicesCleared" });
    void runStore.start(request);
    dispatch({ type: "runStarted" });
  };

  /** LG-21: the result of a finished run stays with its stage; another stage starts with none on screen. A run in progress is never reset. */
  const openStage = (stage: LocalidadesMdmStage) => {
    if (state.runStage !== stage && !isRunActive) runStore.reset();
    dispatch({ type: "stageOpened", stage });
  };

  const closeStage = () => dispatch({ type: "stageClosed" });

  const changeConnection = () => {
    if (isRunActive) return;
    runStore.reset();
    resetCatalog();
    setCandidateEpoch((epoch) => epoch + 1);
    dispatch({ type: "connectionReset" });
  };

  const newRun = () => {
    if (isRunActive) return;
    runStore.reset();
    resetCatalog();
    setCandidateEpoch((epoch) => epoch + 1);
    dispatch({ type: "reset" });
  };

  const renderCurrentStep = (): React.ReactNode => renderStep(state, {
    profiles,
    activeProfileId,
    snapshot,
    nowMs,
    onFieldChange: changeConnectionField,
    onSelectProfile: selectProfile,
    onSaveProfile: (name: string) => saveConnectionProfile(name, connection),
    onDeleteProfile: deleteProfile,
    onChooseFile: chooseFile,
    checkColumns,
    loadTables,
    catalogError,
    candidates,
    fetchGeometry,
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

  if (!state.opened) {
    return state.connected ? (
      <StageList
        connection={state.connection}
        runningStage={isRunActive ? state.runStage : null}
        onOpen={openStage}
        onChangeConnection={changeConnection}
      />
    ) : (
      <ConnectionScreen
        connection={state.connection}
        profiles={profiles}
        activeProfileId={activeProfileId}
        blockingReason={connectionBlockingReason(state.connection)}
        onFieldChange={changeConnectionField}
        onSelectProfile={selectProfile}
        onSaveProfile={(name: string) => saveConnectionProfile(name, connection)}
        onDeleteProfile={deleteProfile}
        onContinue={() => dispatch({ type: "connectionConfirmed" })}
      />
    );
  }

  return (
    <>
      <StageHeader stage={state.stage} busy={isRunActive} onBack={closeStage} />
      <WizardOrchestrator
        steps={steps}
        currentStep={currentId}
        onStepClick={(id) => dispatch({ type: "goTo", step: localidadesMdmStepOfId(id, state.stage) })}
      />
    </>
  );
};

interface StepContext {
  profiles: ReturnType<typeof useConnectionProfiles>["profiles"];
  activeProfileId: string;
  snapshot: LocalidadesMdmRunSnapshot;
  nowMs: number;
  onFieldChange: (field: ConnectionField, value: string) => void;
  onSelectProfile: (profileId: string) => void;
  onSaveProfile: (name: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onChooseFile: (key: SourceKey, file: File) => void;
  checkColumns: (role: LocalidadesMdmTableRole, schema: string, table: string) => Promise<ResolvedColumn[]>;
  loadTables: Parameters<typeof LocalidadesMdmTablesStep>[0]["loadTables"];
  catalogError: string | null;
  candidates: LocalidadCandidatesState;
  fetchGeometry: (candidate: CandidateRef) => Promise<Geometry>;
  dispatch: React.Dispatch<LocalidadesMdmWizardAction>;
  startRun: (request: LocalidadesMdmStartRequest) => void;
  newRun: () => void;
  isRunActive: boolean;
}

/** The matches of the last unmapped analysis, read from the run result; none before an analysis. */
const shapeMatchesOf = (snapshot: LocalidadesMdmRunSnapshot): ShapeMatch[] => {
  const result = snapshot.job?.result;
  return result?.stage === LOCALIDADES_MDM_STAGE.UNMAPPED ? result.shapeMatches : [];
};
function renderStep(state: LocalidadesMdmWizardState, context: StepContext): React.ReactNode {
  const { dispatch } = context;
  const eligible = context.candidates.eligible;
  const shapeMatches = shapeAnalysisCurrent(state) ? shapeMatchesOf(context.snapshot) : [];
  const shapeFillLines = shapeMatches
    .filter((match) => match.cls === SHAPE_MATCH_CLASS.FILL && !match.clashes)
    .map((match) => match.line);
  switch (state.step) {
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
          request={toLocalidadesMdmStartRequest(state, ANALYZE, eligible, shapeFillLines)}
          acknowledged={state.confirmation.acknowledged}
          canAnalyze={canAnalyzeNow(state)}
          canLoad={canLoadNow(state)}
          busy={context.isRunActive}
          runBlockedReason={runBlockedReason(state)}
          shapesSection={
            state.stage === LOCALIDADES_MDM_STAGE.UNMAPPED ? (
              <ShapefileSection
                shapes={state.shapes}
                matches={shapeMatches}
                hasAnalysis={shapeAnalysisCurrent(state) && context.snapshot.job?.result !== undefined}
                onLoaded={(draft) => dispatch({ type: "shapeLoaded", draft })}
                onPatch={(patch) => dispatch({ type: "shapePatched", patch })}
                onAcceptSet={(lines) => dispatch({ type: "shapeAcceptSet", lines })}
                onClear={() => dispatch({ type: "shapeCleared" })}
              />
            ) : undefined
          }
          choicesSection={
            state.stage === LOCALIDADES_MDM_STAGE.UNMAPPED ? (
              <LocalidadChoicesSection
                passwordMissing={state.connection.password === ""}
                candidatesState={context.candidates}
                choices={state.choices}
                onChoose={(code, candidate) => dispatch({ type: "choiceChosen", code, candidate })}
                onClear={(code) => dispatch({ type: "choiceCleared", code })}
                fetchGeometry={context.fetchGeometry}
              />
            ) : undefined
          }
          onConfirmationChange={(patch) => dispatch({ type: "confirmationChanged", patch })}
          onAnalyze={() => {
            if (canAnalyzeNow(state)) {
              dispatch({ type: "analysisRequested" });
              context.startRun(toLocalidadesMdmStartRequest(state, ANALYZE, eligible, shapeFillLines));
            }
          }}
          onLoad={() => {
            if (canLoadNow(state)) context.startRun(toLocalidadesMdmStartRequest(state, LOAD, eligible, shapeFillLines));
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
