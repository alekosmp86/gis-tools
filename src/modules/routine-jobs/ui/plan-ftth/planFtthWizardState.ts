import { PLAN_FTTH_DEFAULT_SCHEMA } from "../../jobs/plan-ftth/constants";
import type { ClientConnection, PlanFtthStartRequest } from "../shared/clientTypes";
import { trimConnection } from "../shared/connectionProfiles";
import { isBlank, connectionBlockingReason, type ConnectionField } from "../shared/wizardConnection";
import type { PlanFtthRunSnapshot } from "../shared/planFtthRunStore";
import { RunPhase } from "../shared/jobRunStore";
import { isPlanYear, planFtthTableOf, yearFromFileName } from "./planFtthFile";
import { PLAN_FTTH_MESSAGES } from "./planFtthTexts";
import { landingStepOf, stepAfterOf, type WizardFlow } from "../shared/wizardFlow";

export const PlanFtthStep = {
  CONNECTION: "connection",
  FILE: "file",
  REVIEW: "review",
  RUN: "run",
  RESULT: "result",
} as const;

export type PlanFtthStep = (typeof PlanFtthStep)[keyof typeof PlanFtthStep];

export interface PlanFtthFileDraft {
  name: string;
  kml: string;
}

export interface PlanFtthConfirmation {
  password: string;
  acknowledged: boolean;
}

export interface PlanFtthWizardState {
  step: PlanFtthStep;
  connection: ClientConnection;
  file: PlanFtthFileDraft | null;
  fileError: string | null;
  year: string;
  schema: string;
  confirmation: PlanFtthConfirmation;
}

export type PlanFtthWizardAction =
  | { type: "connectionChanged"; field: ConnectionField; value: string }
  | { type: "fileRead"; name: string; kml: string }
  | { type: "fileRejected"; message: string }
  | { type: "yearChanged"; year: string }
  | { type: "schemaChanged"; schema: string }
  | { type: "confirmationChanged"; patch: Partial<PlanFtthConfirmation> }
  | { type: "next" }
  | { type: "back" }
  | { type: "goTo"; step: PlanFtthStep }
  | { type: "runStarted" }
  | { type: "reset" };

const STEP_ORDER: readonly PlanFtthStep[] = [
  PlanFtthStep.CONNECTION,
  PlanFtthStep.FILE,
  PlanFtthStep.REVIEW,
  PlanFtthStep.RUN,
  PlanFtthStep.RESULT,
];

const DEFAULT_PORT = "5432";

const emptyConfirmation = (): PlanFtthConfirmation => ({ password: "", acknowledged: false });

function initialPlanFtthWizardState(): PlanFtthWizardState {
  return {
    step: PlanFtthStep.CONNECTION,
    connection: { host: "", port: DEFAULT_PORT, db_name: "", user: "", password: "" },
    file: null,
    fileError: null,
    year: "",
    schema: PLAN_FTTH_DEFAULT_SCHEMA,
    confirmation: emptyConfirmation(),
  };
}

/** The wizard opens on the connection step when no run exists, otherwise on the run status. */
export function initialPlanFtthWizardStateFor(snapshot: PlanFtthRunSnapshot): PlanFtthWizardState {
  const seeded = initialPlanFtthWizardState();
  return snapshot.phase === RunPhase.IDLE ? seeded : { ...seeded, step: PlanFtthStep.RUN };
}

function connectionStepBlockingReason(state: PlanFtthWizardState): string | null {
  return connectionBlockingReason(state.connection) ?? (isBlank(state.schema) ? PLAN_FTTH_MESSAGES.schema : null);
}

function fileBlockingReason(state: PlanFtthWizardState): string | null {
  if (state.file === null) return state.fileError ?? PLAN_FTTH_MESSAGES.file;
  if (!isPlanYear(state.year)) return PLAN_FTTH_MESSAGES.year;
  return null;
}

export function blockingReason(state: PlanFtthWizardState): string | null {
  switch (state.step) {
    case PlanFtthStep.CONNECTION:
      return connectionStepBlockingReason(state);
    case PlanFtthStep.FILE:
      return fileBlockingReason(state);
    default:
      return null;
  }
}

export const runBlockedReason = (state: PlanFtthWizardState): string | null =>
  connectionStepBlockingReason(state) ?? fileBlockingReason(state);

export function canContinue(state: PlanFtthWizardState): boolean {
  return (state.step === PlanFtthStep.CONNECTION || state.step === PlanFtthStep.FILE) && blockingReason(state) === null;
}

export const planFtthTableNameOf = (state: PlanFtthWizardState): string | null =>
  isPlanYear(state.year) && !isBlank(state.schema) ? planFtthTableOf(state.schema, state.year) : null;

const isPasswordTyped = (state: PlanFtthWizardState): boolean =>
  state.confirmation.password !== "" && state.confirmation.password === state.connection.password;

export const canAnalyzeNow = (state: PlanFtthWizardState): boolean =>
  runBlockedReason(state) === null && isPasswordTyped(state);

/** "Cargar ahora" needs the password typed again and the destructive confirmation. The real run checks the KML and the table itself before writing. */
export const canLoadNow = (state: PlanFtthWizardState): boolean =>
  runBlockedReason(state) === null && isPasswordTyped(state) && state.confirmation.acknowledged;

export function toPlanFtthStartRequest(state: PlanFtthWizardState, flags: { dryRun: boolean }): PlanFtthStartRequest {
  return {
    connection: trimConnection(state.connection),
    kml: state.file?.kml ?? "",
    year: state.year.trim(),
    schema: state.schema.trim(),
    dryRun: flags.dryRun,
    confirm: !flags.dryRun,
  };
}

const FLOW: WizardFlow<PlanFtthStep> = { order: STEP_ORDER, review: PlanFtthStep.REVIEW };

/** The typed confirmation lives only while the review is on screen, so it never outlives that step. */
function moveTo(state: PlanFtthWizardState, step: PlanFtthStep): PlanFtthWizardState {
  const landing = landingStepOf(FLOW, state, step, canContinue);
  const leavesReview = state.step === PlanFtthStep.REVIEW && landing !== PlanFtthStep.REVIEW;
  return { ...state, step: landing, confirmation: leavesReview ? emptyConfirmation() : state.confirmation };
}

const stepAfter = (step: PlanFtthStep, delta: number): PlanFtthStep => stepAfterOf(FLOW, step, delta);

export function planFtthWizardReducer(state: PlanFtthWizardState, action: PlanFtthWizardAction): PlanFtthWizardState {
  switch (action.type) {
    case "connectionChanged":
      return { ...state, connection: { ...state.connection, [action.field]: action.value }, confirmation: emptyConfirmation() };
    case "fileRead":
      return {
        ...state,
        file: { name: action.name, kml: action.kml },
        fileError: null,
        year: yearFromFileName(action.name) ?? state.year,
      };
    case "fileRejected":
      return { ...state, file: null, fileError: action.message };
    case "yearChanged":
      return { ...state, year: action.year };
    case "schemaChanged":
      return { ...state, schema: action.schema };
    case "confirmationChanged":
      return { ...state, confirmation: { ...state.confirmation, ...action.patch } };
    case "next":
      return canContinue(state) ? moveTo(state, stepAfter(state.step, 1)) : state;
    case "back":
      return moveTo(state, stepAfter(state.step, -1));
    case "goTo":
      return moveTo(state, action.step);
    case "runStarted":
      return { ...state, step: PlanFtthStep.RUN, confirmation: emptyConfirmation() };
    case "reset":
      return initialPlanFtthWizardState();
  }
}
