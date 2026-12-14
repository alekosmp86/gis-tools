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
import type { LocalidadesMdmTableRef, RawRow } from "../../jobs/localidades-mdm/types";
import type { LocalidadesMdmRunSnapshot } from "../shared/localidadesMdmRunStore";
import type {
  ClientConnection,
  LocalidadesMdmCatalogStartRequest,
  LocalidadesMdmStartRequest,
  LocalidadesMdmUnmappedStartRequest,
} from "../shared/clientTypes";
import { trimConnection } from "../shared/connectionProfiles";
import { RunPhase } from "../shared/jobRunStore";
import { connectionBlockingReason, type ConnectionField } from "../shared/wizardConnection";
import { landingStepOf, stepAfterOf, type WizardFlow } from "../shared/wizardFlow";
import { LOCALIDADES_FILES_MISSING_MESSAGE } from "./localidadesMdmTexts";

export const LocalidadesMdmStep = {
  CONNECTION: "connection",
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

export interface LocalidadesMdmWizardState {
  step: LocalidadesMdmStep;
  connection: ClientConnection;
  stage: LocalidadesMdmStage;
  sources: Record<SourceKey, SourceState>;
  slots: Record<LocalidadesMdmTableRole, LocalidadesMdmSlotDraft>;
  confirmation: LocalidadesMdmConfirmation;
}

export type LocalidadesMdmWizardAction =
  | { type: "connectionChanged"; field: ConnectionField; value: string }
  | { type: "stageChanged"; stage: LocalidadesMdmStage }
  | { type: "sourceRead"; key: SourceKey; draft: SourceDraft }
  | { type: "sourceRejected"; key: SourceKey; message: string }
  | { type: "slotSchemaChanged"; key: LocalidadesMdmTableRole; schema: string }
  | { type: "slotTableChosen"; key: LocalidadesMdmTableRole; table: string; valid: boolean }
  | { type: "confirmationChanged"; patch: Partial<LocalidadesMdmConfirmation> }
  | { type: "next" }
  | { type: "back" }
  | { type: "goTo"; step: LocalidadesMdmStep }
  | { type: "runStarted" }
  | { type: "reset" };

const STEP_ORDER_BY_STAGE: Record<LocalidadesMdmStage, readonly LocalidadesMdmStep[]> = {
  [LOCALIDADES_MDM_STAGE.CATALOG]: [
    LocalidadesMdmStep.CONNECTION,
    LocalidadesMdmStep.FILES,
    LocalidadesMdmStep.TABLES,
    LocalidadesMdmStep.REVIEW,
    LocalidadesMdmStep.RESULT,
  ],
  [LOCALIDADES_MDM_STAGE.UNMAPPED]: [
    LocalidadesMdmStep.CONNECTION,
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

const emptySource = (): SourceState => ({ draft: null, error: null });

const emptySlot = (role: LocalidadesMdmTableRole): LocalidadesMdmSlotDraft => ({
  ...LOCALIDADES_DEFAULT_TABLES[role],
  valid: false,
});

const ALL_ROLES: readonly LocalidadesMdmTableRole[] = Object.values(LOCALIDADES_MDM_TABLE_ROLE);

function initialLocalidadesMdmWizardState(): LocalidadesMdmWizardState {
  return {
    step: LocalidadesMdmStep.CONNECTION,
    connection: { host: "", port: DEFAULT_PORT, db_name: "", user: "", password: "" },
    stage: LOCALIDADES_MDM_STAGE.CATALOG,
    sources: { [SOURCE_KEY.CATALOG]: emptySource(), [SOURCE_KEY.MAPPING]: emptySource() },
    slots: Object.fromEntries(ALL_ROLES.map((role) => [role, emptySlot(role)])) as Record<
      LocalidadesMdmTableRole,
      LocalidadesMdmSlotDraft
    >,
    confirmation: emptyConfirmation(),
  };
}

/** The wizard opens on the connection step when no run exists, otherwise on the result step. */
export function initialLocalidadesMdmWizardStateFor(snapshot: LocalidadesMdmRunSnapshot): LocalidadesMdmWizardState {
  const seeded = initialLocalidadesMdmWizardState();
  return snapshot.phase === RunPhase.IDLE ? seeded : { ...seeded, step: LocalidadesMdmStep.RESULT };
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
    case LocalidadesMdmStep.CONNECTION:
      return connectionBlockingReason(state.connection);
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
    (state.step === LocalidadesMdmStep.CONNECTION ||
      state.step === LocalidadesMdmStep.FILES ||
      state.step === LocalidadesMdmStep.TABLES) &&
    blockingReason(state) === null
  );
}

const isPasswordTyped = (state: LocalidadesMdmWizardState): boolean =>
  state.confirmation.password !== "" && state.confirmation.password === state.connection.password;

export const canAnalyzeNow = (state: LocalidadesMdmWizardState): boolean =>
  runBlockedReason(state) === null && isPasswordTyped(state);

/** "Cargar ahora" needs the password typed again and the confirmation. The real run checks the files and the tables itself, before writing. */
export const canLoadNow = (state: LocalidadesMdmWizardState): boolean =>
  runBlockedReason(state) === null && isPasswordTyped(state) && state.confirmation.acknowledged;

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

function toUnmappedStartRequest(
  state: LocalidadesMdmWizardState,
  flags: { dryRun: boolean }
): LocalidadesMdmUnmappedStartRequest {
  return {
    connection: trimConnection(state.connection),
    stage: LOCALIDADES_MDM_STAGE.UNMAPPED,
    tables: tableRefsOf(state, TABLE_ROLES_BY_STAGE[LOCALIDADES_MDM_STAGE.UNMAPPED]) as Record<UnmappedTableRole, LocalidadesMdmTableRef>,
    dryRun: flags.dryRun,
    confirm: !flags.dryRun,
  };
}

export function toLocalidadesMdmStartRequest(
  state: LocalidadesMdmWizardState,
  flags: { dryRun: boolean }
): LocalidadesMdmStartRequest {
  return state.stage === LOCALIDADES_MDM_STAGE.CATALOG
    ? toCatalogStartRequest(state, flags)
    : toUnmappedStartRequest(state, flags);
}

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

const withoutDependents = (state: LocalidadesMdmWizardState): LocalidadesMdmWizardState => ({
  ...state,
  slots: Object.fromEntries(ALL_ROLES.map((role) => [role, { ...state.slots[role], valid: false }])) as Record<
    LocalidadesMdmTableRole,
    LocalidadesMdmSlotDraft
  >,
  confirmation: emptyConfirmation(),
});

function connectionReducer(state: LocalidadesMdmWizardState, field: ConnectionField, value: string): LocalidadesMdmWizardState {
  const connection = { ...state.connection, [field]: value };
  if (field === SECRET_CONNECTION_FIELD.PASSWORD) return { ...state, connection, confirmation: emptyConfirmation() };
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
    case "stageChanged":
      return { ...state, stage: action.stage, confirmation: emptyConfirmation() };
    case "sourceRead":
      return sourceReducer(state, action.key, { draft: action.draft, error: null });
    case "sourceRejected":
      return sourceReducer(state, action.key, { draft: null, error: action.message });
    case "slotSchemaChanged":
      return {
        ...state,
        slots: { ...state.slots, [action.key]: { schema: action.schema, table: "", valid: false } },
      };
    case "slotTableChosen":
      return {
        ...state,
        slots: { ...state.slots, [action.key]: { ...state.slots[action.key], table: action.table, valid: action.valid } },
      };
    case "confirmationChanged":
      return { ...state, confirmation: { ...state.confirmation, ...action.patch } };
    case "next":
      return canContinue(state) ? moveTo(state, stepAfter(state, 1)) : state;
    case "back":
      return moveTo(state, stepAfter(state, -1));
    case "goTo":
      return moveTo(state, action.step);
    case "runStarted":
      return { ...state, step: LocalidadesMdmStep.RESULT, confirmation: emptyConfirmation() };
    case "reset":
      return initialLocalidadesMdmWizardState();
  }
}

export const sourceHeadersOf = (key: SourceKey): readonly string[] => SOURCE_HEADERS[key];
