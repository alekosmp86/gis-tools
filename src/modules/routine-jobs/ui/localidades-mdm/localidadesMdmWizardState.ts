import {
  CATALOG_HEADERS,
  LOCALIDADES_DEFAULT_TABLES,
  LOCALIDADES_MDM_STAGE,
  LOCALIDADES_MDM_TABLE_ROLE,
  MAPPING_HEADERS,
  TABLE_ROLES_BY_STAGE,
  type CatalogTableRole,
  type LocalidadesMdmStage,
  type LocalidadesMdmTableRole,
  type UnmappedTableRole,
} from "../../jobs/localidades-mdm/constants";
import type {
  LocalidadCandidate,
  LocalidadChoice,
  LocalidadNameRef,
  LocalidadesMdmTableRef,
  RawRow,
} from "../../jobs/localidades-mdm/types";
import type { ShapeRecordDraft } from "./shapes/readShapefileFeatures";
import { RunPhase } from "../shared/jobRunStore";
import type { LocalidadesMdmRunSnapshot } from "../shared/localidadesMdmRunStore";
import { detectShapeAttributes } from "./shapes/shapeAttributeDetection";
import type {
  ClientConnection,
  LocalidadCandidateTables,
  LocalidadesMdmCandidatesRequest,
  LocalidadesMdmCatalogStartRequest,
  LocalidadesMdmStartRequest,
  LocalidadesMdmUnmappedStartRequest,
  ShapeUploadRequest,
} from "../shared/clientTypes";
import { trimConnection } from "../shared/connectionProfiles";
import { connectionBlockingReason, type ConnectionField } from "../shared/wizardConnection";
import { landingStepOf, stepAfterOf, type WizardFlow } from "../shared/wizardFlow";
import { LOCALIDADES_FILES_MISSING_MESSAGE } from "./localidadesMdmTexts";

export const LocalidadesMdmStep = {
  FILES: "files",
  TABLES: "tables",
  REVIEW: "review",
  RESULT: "result",
} as const;

export type LocalidadesMdmStep = (typeof LocalidadesMdmStep)[keyof typeof LocalidadesMdmStep];

export const SOURCE_KEY = {
  CATALOG: "catalog",
  MAPPING: "mapping",
} as const;

export type SourceKey = (typeof SOURCE_KEY)[keyof typeof SOURCE_KEY];

export interface SourceDraft {
  fileName: string;
  rows: RawRow[];
}

export interface SourceState {
  draft: SourceDraft | null;
  error: string | null;
}

export interface LocalidadesMdmSlotDraft {
  schema: string;
  table: string;
  valid: boolean;
}

export interface LocalidadesMdmConfirmation {
  password: string;
  acknowledged: boolean;
}

/** The codes the user chose on Revisar, by locality code: nothing is preselected. */
export type LocalidadChoiceDrafts = Record<string, LocalidadCandidate>;

export interface LocalidadesMdmWizardState {
  step: LocalidadesMdmStep;
  connection: ClientConnection;
  stage: LocalidadesMdmStage;
  sources: Record<SourceKey, SourceState>;
  slots: Record<LocalidadesMdmTableRole, LocalidadesMdmSlotDraft>;
  choices: LocalidadChoiceDrafts;
  shapes: ShapeDraft | null;
  /** The key of the file and mapping the last analysis was asked for; the shapefile matches count only while it matches. */
  shapeAnalysisKey: string | null;
  confirmation: LocalidadesMdmConfirmation;
  /** True while a stage is open; the list of stages is shown otherwise. */
  opened: boolean;
  /** True once the connection is confirmed: the stage list is shown only then. */
  connected: boolean;
  /** The stage whose run the store holds: its result is shown only in that stage. */
  runStage: LocalidadesMdmStage | null;
  /** The state each stage kept when the user left it, restored when it is opened again. */
  saved: Partial<Record<LocalidadesMdmStage, StageSnapshot>>;
}

/** The part of the wizard state that belongs to one stage. */
export interface StageSnapshot {
  step: LocalidadesMdmStep;
  sources: Record<SourceKey, SourceState>;
  choices: LocalidadChoiceDrafts;
  shapes: ShapeDraft | null;
  shapeAnalysisKey: string | null;
  confirmation: LocalidadesMdmConfirmation;
}

/** LG-19: the optional shapefile read in the browser; its matches come from the analysis. */
export interface ShapeDraft {
  fileName: string;
  srid: number;
  attributes: string[];
  records: ShapeRecordDraft[];
  codeAttr: string | null;
  nameAttr: string | null;
  prefixAttr: string | null;
  label: string;
  accepted: number[];
  decided: boolean;
  /** Records without geometry, left out of the file's features. */
  dropped: number;
}

export type LocalidadesMdmWizardAction =
  | { type: "connectionChanged"; field: ConnectionField; value: string }
  | { type: "stageOpened"; stage: LocalidadesMdmStage }
  | { type: "stageClosed" }
  | { type: "connectionConfirmed" }
  | { type: "connectionReset" }
  | { type: "sourceRead"; key: SourceKey; draft: SourceDraft }
  | { type: "sourceRejected"; key: SourceKey; message: string }
  | { type: "slotSchemaChanged"; key: LocalidadesMdmTableRole; schema: string }
  | { type: "slotTableChosen"; key: LocalidadesMdmTableRole; table: string; valid: boolean }
  | { type: "choiceChosen"; code: string; candidate: LocalidadCandidate }
  | { type: "choiceCleared"; code: string }
  | { type: "shapeLoaded"; draft: Pick<ShapeDraft, "fileName" | "srid" | "attributes" | "records" | "dropped"> }
  | { type: "choicesCleared" }
  | { type: "shapeCleared" }
  | { type: "shapePatched"; patch: Partial<Pick<ShapeDraft, "codeAttr" | "nameAttr" | "prefixAttr" | "label">> }
  | { type: "shapeAcceptSet"; lines: number[] }
  | { type: "analysisRequested" }
  | { type: "confirmationChanged"; patch: Partial<LocalidadesMdmConfirmation> }
  | { type: "next" }
  | { type: "back" }
  | { type: "goTo"; step: LocalidadesMdmStep }
  | { type: "runStarted" }
  | { type: "reset" };

/** The stepper of each stage: the connection is made once, before the list of stages. */
const STEP_ORDER_BY_STAGE: Record<LocalidadesMdmStage, readonly LocalidadesMdmStep[]> = {
  [LOCALIDADES_MDM_STAGE.CATALOG]: [
    LocalidadesMdmStep.FILES,
    LocalidadesMdmStep.TABLES,
    LocalidadesMdmStep.REVIEW,
    LocalidadesMdmStep.RESULT,
  ],
  [LOCALIDADES_MDM_STAGE.UNMAPPED]: [
    LocalidadesMdmStep.TABLES,
    LocalidadesMdmStep.REVIEW,
    LocalidadesMdmStep.RESULT,
  ],
};

export const stepOrderOf = (stage: LocalidadesMdmStage): readonly LocalidadesMdmStep[] => STEP_ORDER_BY_STAGE[stage];

const DEFAULT_PORT = "5432";

const SECRET_CONNECTION_FIELD = { PASSWORD: "password" } as const satisfies Record<string, ConnectionField>;

const MESSAGES = {
  schema: "Indique el esquema de cada tabla.",
  table: "Elija una tabla para cada rol.",
  distinct: "Cada rol debe apuntar a una tabla distinta: no repita el mismo esquema y nombre.",
  invalid: "Alguna tabla tiene columnas faltantes o ambiguas.",
} as const;

const isBlank = (value: string): boolean => value.trim() === "";

const emptyConfirmation = (): LocalidadesMdmConfirmation => ({ password: "", acknowledged: false });

/** LG-21: what the open stage holds, kept when the user leaves it. */
const snapshotOf = (state: LocalidadesMdmWizardState): StageSnapshot => ({
  step: state.step,
  sources: state.sources,
  choices: state.choices,
  shapes: state.shapes,
  shapeAnalysisKey: state.shapeAnalysisKey,
  confirmation: emptyConfirmation(),
});

/** A stage opened for the first time starts at its first step, with nothing chosen. Table slots are shared by both stages and never snapshotted. */
const freshSnapshotOf = (stage: LocalidadesMdmStage): StageSnapshot => ({
  step: stepOrderOf(stage)[0],
  sources: { [SOURCE_KEY.CATALOG]: emptySource(), [SOURCE_KEY.MAPPING]: emptySource() },
  choices: {},
  shapes: null,
  shapeAnalysisKey: null,
  confirmation: emptyConfirmation(),
});

const withSnapshot = (state: LocalidadesMdmWizardState, snapshot: StageSnapshot): LocalidadesMdmWizardState => ({ ...state, ...snapshot });

/** LG-21: opens a stage with the state it kept, or a fresh one; the stage it leaves keeps its state. */
function stageOpenedReducer(state: LocalidadesMdmWizardState, stage: LocalidadesMdmStage): LocalidadesMdmWizardState {
  const saved = state.opened ? { ...state.saved, [state.stage]: snapshotOf(state) } : state.saved;
  const kept = saved[stage] ?? freshSnapshotOf(stage);
  const runKept = state.runStage === stage;
  const snapshot = runKept ? kept : { ...kept, step: stepOrderOf(stage)[0], shapeAnalysisKey: null };
  return withSnapshot({ ...state, stage, opened: true, saved, runStage: runKept ? state.runStage : null }, snapshot);
}

/** LG-21: leaving a stage keeps what it holds. */
function stageClosedReducer(state: LocalidadesMdmWizardState): LocalidadesMdmWizardState {
  return state.opened
    ? { ...state, opened: false, step: stepOrderOf(state.stage)[0], saved: { ...state.saved, [state.stage]: snapshotOf(state) } }
    : state;
}

const emptySource = (): SourceState => ({ draft: null, error: null });

const withoutKey = (choices: LocalidadChoiceDrafts, code: string): LocalidadChoiceDrafts =>
  Object.fromEntries(Object.entries(choices).filter(([key]) => key !== code));

const emptySlot = (role: LocalidadesMdmTableRole): LocalidadesMdmSlotDraft => ({
  ...LOCALIDADES_DEFAULT_TABLES[role],
  valid: false,
});

const ALL_ROLES: readonly LocalidadesMdmTableRole[] = Object.values(LOCALIDADES_MDM_TABLE_ROLE);

/** LG-21 after a remount: a run that exists (starting, running or done) opens its stage on the result, so it stays reachable. */
export function initialLocalidadesMdmWizardStateFor(snapshot: LocalidadesMdmRunSnapshot): LocalidadesMdmWizardState {
  const seeded = initialLocalidadesMdmWizardState();
  if (snapshot.phase === RunPhase.IDLE || snapshot.plan === undefined) return seeded;
  const stage = snapshot.plan.localidadesMdmStage;
  return { ...seeded, stage, runStage: stage, opened: true, step: LocalidadesMdmStep.RESULT };
}

export function initialLocalidadesMdmWizardState(): LocalidadesMdmWizardState {
  return {
    step: stepOrderOf(LOCALIDADES_MDM_STAGE.CATALOG)[0],
    connected: false,
    runStage: null,
    connection: { host: "", port: DEFAULT_PORT, db_name: "", user: "", password: "" },
    stage: LOCALIDADES_MDM_STAGE.CATALOG,
    sources: { [SOURCE_KEY.CATALOG]: emptySource(), [SOURCE_KEY.MAPPING]: emptySource() },
    slots: Object.fromEntries(ALL_ROLES.map((role) => [role, emptySlot(role)])) as Record<
      LocalidadesMdmTableRole,
      LocalidadesMdmSlotDraft
    >,
    choices: {},
    shapes: null,
    shapeAnalysisKey: null,
    opened: false,
    saved: {},
    confirmation: emptyConfirmation(),
  };
}

/** LG-21: "Nueva ejecución" starts the current stage again from its first step; the connection and the other stage stay. */
function resetCurrentStage(state: LocalidadesMdmWizardState): LocalidadesMdmWizardState {
  return {
    ...state,
    step: stepOrderOf(state.stage)[0],
    choices: {},
    shapes: null,
    shapeAnalysisKey: null,
    confirmation: emptyConfirmation(),
    runStage: state.runStage === state.stage ? null : state.runStage,
  };
}

/** Names already chosen in the same schema by another role of the stage: a table cannot repeat them. */
export function excludedLocalidadesTablesOf(
  state: LocalidadesMdmWizardState
): Record<LocalidadesMdmTableRole, string[]> {
  const roles = TABLE_ROLES_BY_STAGE[state.stage];
  const excludedAt = (ownRole: LocalidadesMdmTableRole): string[] => {
    const own = state.slots[ownRole];
    const names = roles
      .filter((role) => role !== ownRole && state.slots[role].schema.trim() === own.schema.trim())
      .map((role) => state.slots[role].table.trim())
      .filter((name) => name !== "");
    return [...new Set(names)];
  };
  return Object.fromEntries(ALL_ROLES.map((role) => [role, excludedAt(role)])) as Record<LocalidadesMdmTableRole, string[]>;
}

const filesBlockingReason = (state: LocalidadesMdmWizardState): string | null => {
  if (state.sources[SOURCE_KEY.CATALOG].draft === null || state.sources[SOURCE_KEY.MAPPING].draft === null) {
    return LOCALIDADES_FILES_MISSING_MESSAGE;
  }
  return null;
};

function tablesBlockingReason(state: LocalidadesMdmWizardState): string | null {
  const slots = TABLE_ROLES_BY_STAGE[state.stage].map((role) => state.slots[role]);
  if (slots.some((slot) => isBlank(slot.schema))) return MESSAGES.schema;
  if (slots.some((slot) => isBlank(slot.table))) return MESSAGES.table;
  const names = slots.map((slot) => `${slot.schema.trim()}.${slot.table.trim()}`);
  if (new Set(names).size !== names.length) return MESSAGES.distinct;
  if (slots.some((slot) => !slot.valid)) return MESSAGES.invalid;
  return null;
}

const runFilesReason = (state: LocalidadesMdmWizardState): string | null =>
  state.stage === LOCALIDADES_MDM_STAGE.CATALOG ? filesBlockingReason(state) : null;

export function blockingReason(state: LocalidadesMdmWizardState): string | null {
  switch (state.step) {
    case LocalidadesMdmStep.FILES:
      return filesBlockingReason(state);
    case LocalidadesMdmStep.TABLES:
      return tablesBlockingReason(state);
    default:
      return null;
  }
}

export const runBlockedReason = (state: LocalidadesMdmWizardState): string | null =>
  connectionBlockingReason(state.connection) ?? runFilesReason(state) ?? tablesBlockingReason(state);

export function canContinue(state: LocalidadesMdmWizardState): boolean {
  return (
    (state.step === LocalidadesMdmStep.FILES || state.step === LocalidadesMdmStep.TABLES) &&
    blockingReason(state) === null
  );
}

const isPasswordTyped = (state: LocalidadesMdmWizardState): boolean =>
  state.confirmation.password !== "" && state.confirmation.password === state.connection.password;

export const canAnalyzeNow = (state: LocalidadesMdmWizardState): boolean =>
  runBlockedReason(state) === null && isPasswordTyped(state);

/** "Cargar ahora" needs the password typed again and the confirmation. The real run checks the files and the tables itself, before writing. */
export const canLoadNow = (state: LocalidadesMdmWizardState): boolean =>
  runBlockedReason(state) === null &&
  isPasswordTyped(state) &&
  state.confirmation.acknowledged &&
  shapeAnalysisCurrent(state) &&
  !shapeLabelMissing(state);

/** The file and the mapping a shapefile analysis is about: a new file or another attribute makes the analysis stale. */
const shapeKeyOf = (shapes: ShapeDraft | null): string | null =>
  shapes === null
    ? null
    : [shapes.fileName, shapes.srid, shapes.codeAttr ?? "", shapes.nameAttr ?? "", shapes.prefixAttr ?? "", shapes.records.length].join("|");

/** True when the shown matches are the analysis of the file and mapping on screen. */
export const shapeAnalysisCurrent = (state: LocalidadesMdmWizardState): boolean =>
  state.shapes === null || state.shapeAnalysisKey === shapeKeyOf(state.shapes);

/** The source name is required when the run writes a shape: decided lines, or the fills that the defaults would accept. */
const shapeLabelMissing = (state: LocalidadesMdmWizardState): boolean =>
  state.shapes !== null && state.shapes.label.trim() === "" && (!state.shapes.decided || state.shapes.accepted.length > 0);

/** A new attribute mapping drops the lines the user chose for the old one. */
const patchedShapesOf = (shapes: ShapeDraft, patch: Partial<Pick<ShapeDraft, "codeAttr" | "nameAttr" | "prefixAttr" | "label">>): ShapeDraft => {
  const mappingChanged = patch.codeAttr !== undefined || patch.nameAttr !== undefined || patch.prefixAttr !== undefined;
  const next = { ...shapes, ...patch };
  return mappingChanged ? { ...next, accepted: [], decided: false } : next;
};

const sourceRequestOf = (draft: SourceDraft | null): { fileName: string; rows: RawRow[] } => ({
  fileName: draft?.fileName ?? "",
  rows: draft?.rows ?? [],
});

const tableRefsOf = (
  state: LocalidadesMdmWizardState,
  roles: readonly LocalidadesMdmTableRole[]
): Partial<Record<LocalidadesMdmTableRole, LocalidadesMdmTableRef>> =>
  Object.fromEntries(
    roles.map((role) => [role, { schema: state.slots[role].schema.trim(), table: state.slots[role].table.trim() }])
  );

function toCatalogStartRequest(
  state: LocalidadesMdmWizardState,
  flags: { dryRun: boolean }
): LocalidadesMdmCatalogStartRequest {
  return {
    connection: trimConnection(state.connection),
    stage: LOCALIDADES_MDM_STAGE.CATALOG,
    tables: tableRefsOf(state, TABLE_ROLES_BY_STAGE[LOCALIDADES_MDM_STAGE.CATALOG]) as Record<CatalogTableRole, LocalidadesMdmTableRef>,
    catalog: sourceRequestOf(state.sources[SOURCE_KEY.CATALOG].draft),
    mapping: sourceRequestOf(state.sources[SOURCE_KEY.MAPPING].draft),
    dryRun: flags.dryRun,
    confirm: !flags.dryRun,
  };
}

/** LM-29: the chosen codes as the server reads them. Only the choices whose row is in the eligible list are sent: any other would block the run. */
const choicesRequestOf = (choices: LocalidadChoiceDrafts, eligible: readonly LocalidadNameRef[] | null): LocalidadChoice[] => {
  const eligibleCodes = new Set((eligible ?? []).map((row) => row.code));
  return Object.entries(choices)
    .filter(([code]) => eligibleCodes.has(code))
    .map(([code, candidate]) => ({ code, source: candidate.source, id: candidate.id }));
};

function toUnmappedStartRequest(
  state: LocalidadesMdmWizardState,
  flags: { dryRun: boolean },
  eligible: readonly LocalidadNameRef[] | null,
  shapeFillLines: readonly number[]
): LocalidadesMdmUnmappedStartRequest {
  return {
    connection: trimConnection(state.connection),
    stage: LOCALIDADES_MDM_STAGE.UNMAPPED,
    tables: tableRefsOf(state, TABLE_ROLES_BY_STAGE[LOCALIDADES_MDM_STAGE.UNMAPPED]) as Record<UnmappedTableRole, LocalidadesMdmTableRef>,
    choices: choicesRequestOf(state.choices, eligible),
    shapes: shapesRequestOf(state.shapes, shapeFillLines),
    dryRun: flags.dryRun,
    confirm: !flags.dryRun,
  };
}

/** `eligible` is the rows of the current analysis without a code; null when no analysis matches the tables. */
export function toLocalidadesMdmStartRequest(
  state: LocalidadesMdmWizardState,
  flags: { dryRun: boolean },
  eligible: readonly LocalidadNameRef[] | null = null,
  shapeFillLines: readonly number[] = []
): LocalidadesMdmStartRequest {
  return state.stage === LOCALIDADES_MDM_STAGE.CATALOG
    ? toCatalogStartRequest(state, flags)
    : toUnmappedStartRequest(state, flags, eligible, shapeFillLines);
}

const attributeTextOf = (attributes: Record<string, unknown>, field: string | null): string | null => {
  if (field === null) return null;
  const text = String(attributes[field] ?? "").trim();
  return text === "" ? null : text;
};

/** LG-19: the shapefile as the run reads it. Accepted lines are the user's choice, or the fills of the last analysis until the user decides. */
const shapesRequestOf = (shapes: ShapeDraft | null, shapeFillLines: readonly number[]): ShapeUploadRequest | null => {
  if (shapes === null) return null;
  return {
    fileName: shapes.fileName,
    srid: shapes.srid,
    label: shapes.label.trim(),
    features: shapes.records.map((record) => ({
      line: record.line,
      code: attributeTextOf(record.attributes, shapes.codeAttr),
      prefix: attributeTextOf(record.attributes, shapes.prefixAttr),
      name: attributeTextOf(record.attributes, shapes.nameAttr),
      geometry: record.geometry,
    })),
    prefixAttribute: shapes.prefixAttr !== null,
    accepted: shapes.decided ? shapes.accepted : [...shapeFillLines],
  };
};

/** The connection and every unmapped table: the request the picker reads its places and the rows that need a code with. */
export const candidatesRequestOf = (state: LocalidadesMdmWizardState): LocalidadesMdmCandidatesRequest => ({
  connection: trimConnection(state.connection),
  tables: tableRefsOf(state, TABLE_ROLES_BY_STAGE[LOCALIDADES_MDM_STAGE.UNMAPPED]) as LocalidadCandidateTables,
});

/** The code picker is read on Revisar of the unmapped stage only. */
export const isChoosingStep = (state: LocalidadesMdmWizardState): boolean =>
  state.stage === LOCALIDADES_MDM_STAGE.UNMAPPED && state.step === LocalidadesMdmStep.REVIEW;

const flowOf = (stage: LocalidadesMdmStage): WizardFlow<LocalidadesMdmStep> => ({
  order: stepOrderOf(stage),
  review: LocalidadesMdmStep.REVIEW,
});

/** The typed confirmation lives only while the review is on screen, so it never outlives that step. */
function moveTo(state: LocalidadesMdmWizardState, step: LocalidadesMdmStep): LocalidadesMdmWizardState {
  const landing = landingStepOf(flowOf(state.stage), state, step, canContinue);
  const leavesReview = state.step === LocalidadesMdmStep.REVIEW && landing !== LocalidadesMdmStep.REVIEW;
  return { ...state, step: landing, confirmation: leavesReview ? emptyConfirmation() : state.confirmation };
}

const stepAfter = (state: LocalidadesMdmWizardState, delta: number): LocalidadesMdmStep =>
  stepAfterOf(flowOf(state.stage), state.step, delta);

/** The choices name rows of the database they were read from: a change of connection or tables drops them. */
const withoutDependents = (state: LocalidadesMdmWizardState): LocalidadesMdmWizardState => ({
  ...state,
  slots: Object.fromEntries(ALL_ROLES.map((role) => [role, { ...state.slots[role], valid: false }])) as Record<
    LocalidadesMdmTableRole,
    LocalidadesMdmSlotDraft
  >,
  choices: {},
  confirmation: emptyConfirmation(),
});

function connectionReducer(state: LocalidadesMdmWizardState, field: ConnectionField, value: string): LocalidadesMdmWizardState {
  const connection = { ...state.connection, [field]: value };
  if (field === SECRET_CONNECTION_FIELD.PASSWORD) return { ...state, connection, choices: {}, confirmation: emptyConfirmation() };
  return withoutDependents({ ...state, connection });
}

function sourceReducer(state: LocalidadesMdmWizardState, key: SourceKey, next: SourceState): LocalidadesMdmWizardState {
  return { ...state, sources: { ...state.sources, [key]: next }, confirmation: emptyConfirmation() };
}

const SOURCE_HEADERS: Record<SourceKey, readonly string[]> = {
  [SOURCE_KEY.CATALOG]: CATALOG_HEADERS,
  [SOURCE_KEY.MAPPING]: MAPPING_HEADERS,
};

export function localidadesMdmWizardReducer(
  state: LocalidadesMdmWizardState,
  action: LocalidadesMdmWizardAction
): LocalidadesMdmWizardState {
  switch (action.type) {
    case "connectionChanged":
      return connectionReducer(state, action.field, action.value);
    case "stageOpened":
      return stageOpenedReducer(state, action.stage);
    case "stageClosed":
      return stageClosedReducer(state);
    case "connectionReset":
      return initialLocalidadesMdmWizardState();
    case "shapeLoaded":
      return { ...state, shapes: { ...action.draft, ...detectShapeAttributes(action.draft.attributes), label: "", accepted: [], decided: false } };
    case "shapeCleared":
      return { ...state, shapes: null };
    case "shapePatched":
      return state.shapes === null ? state : { ...state, shapes: patchedShapesOf(state.shapes, action.patch) };
    case "analysisRequested":
      return { ...state, shapeAnalysisKey: shapeKeyOf(state.shapes) };
    case "shapeAcceptSet":
      return state.shapes === null ? state : { ...state, shapes: { ...state.shapes, accepted: action.lines, decided: true } };
    case "sourceRead":
      return sourceReducer(state, action.key, { draft: action.draft, error: null });
    case "sourceRejected":
      return sourceReducer(state, action.key, { draft: null, error: action.message });
    case "slotSchemaChanged":
      return {
        ...state,
        slots: { ...state.slots, [action.key]: { schema: action.schema, table: "", valid: false } },
        choices: {},
        shapes: null,
        shapeAnalysisKey: null,
      };
    case "slotTableChosen": {
      const previous = state.slots[action.key];
      const choiceRowsChange = previous.table !== action.table || (previous.valid && !action.valid);
      return {
        ...state,
        shapes: null,
        shapeAnalysisKey: null,
        slots: { ...state.slots, [action.key]: { ...previous, table: action.table, valid: action.valid } },
        choices: choiceRowsChange ? {} : state.choices,
      };
    }
    case "choiceChosen":
      return { ...state, choices: { ...state.choices, [action.code]: action.candidate } };
    case "choiceCleared":
      return { ...state, choices: withoutKey(state.choices, action.code) };
    case "choicesCleared":
      return { ...state, choices: {} };
    case "confirmationChanged":
      return { ...state, confirmation: { ...state.confirmation, ...action.patch } };
    case "next":
      return canContinue(state) ? moveTo(state, stepAfter(state, 1)) : state;
    case "back":
      return moveTo(state, stepAfter(state, -1));
    case "goTo":
      return moveTo(state, action.step);
    case "runStarted":
      return { ...state, step: LocalidadesMdmStep.RESULT, runStage: state.stage, confirmation: emptyConfirmation() };
    case "reset":
      return resetCurrentStage(state);
    case "connectionConfirmed":
      return connectionBlockingReason(state.connection) === null && state.connection.password !== ""
        ? { ...state, connected: true }
        : state;
  }
}

export const sourceHeadersOf = (key: SourceKey): readonly string[] => SOURCE_HEADERS[key];
