import {
  EJES_DEFAULT_TABLES,
  EJES_ROLES,
  EJES_TABLE_ROLE,
  MANUAL_SPLIT_REASON,
  type EjesDepartment,
  type EjesTableRole,
  type ManualSplitReason,
} from "../../jobs/ejes-ide/constants";
import { summaryOf } from "../../jobs/ejes-ide/domain/loadMapping";
import { DETAIL_LIST_LIMIT } from "../../jobs/shared/limits";
import type { EjesManualSplit, EjesResult, EjesTwinPick } from "../../jobs/ejes-ide/types";
import { connectionBlockingReason, type ConnectionField } from "../shared/wizardConnection";
import type { ClientConnection } from "../shared/clientTypes";
import type {
  EjesGeometryMapBase,
  EjesLoadRequest,
  EjesSplitPointsBase,
  EjesStartRequest,
} from "./shared/ejesIdeClientTypes";
import { trimConnection } from "../shared/connectionProfiles";
import {
  acceptanceAfter,
  appliedKeysOf,
  carriedAcceptanceOf,
  carryHoldsOn,
  EjesAcceptList,
  materializedAcceptance,
  staleKeysOf,
  offeredRenameChoicesOf,
  acceptedRequestOf,
  acceptKeysOf,
  ignoredRefsAfter,
  manualSplitOf,
  manualSplitRequestsOf,
  manualSplitsAfter,
  pointChoicesAfter,
  pointChoicesOf,
  renameChoiceAfter,
  renameChoicesOf,
  twinPicksAfter,
  type EjesAcceptance,
  type EjesAcceptChange,
  type EjesAcceptKeys,
  type EjesIgnoredRefChange,
  type EjesManualSplitChange,
  type EjesPointChoiceKey,
  type EjesPointChoicesChange,
  type EjesTwinPickChange,
} from "./ejesAccept";
import { renamedStreetRowsOf, type EjesRenamedNameChoice } from "./ejesRenamedStreetsView";
import { ejesAnalysisKeyOf } from "./shared/ejesIdeAnalysisKey";
import type { EjesRunSnapshot } from "./shared/ejesIdeRunStore";
import { RunPhase } from "../shared/jobRunStore";

export const EjesStep = {
  CONNECTION: "connection",
  TABLES: "tables",
  REVIEW: "review",
  RESULT: "result",
} as const;

export type EjesStep = (typeof EjesStep)[keyof typeof EjesStep];

export interface EjesSlotDraft {
  schema: string;
  table: string;
  valid: boolean;
}

export interface EjesWizardState {
  step: EjesStep;
  connection: ClientConnection;
  slots: Record<EjesTableRole, EjesSlotDraft>;
  /** The department the run is limited to; null for the whole country. Changing it drops the analysis inputs, as a table change does. */
  department: EjesDepartment | null;
  confirmation: { password: string };
  /** The rows accepted on the review lists; cleared when the connection or a table changes. */
  acceptance: EjesAcceptance | null;
  /** The copies the user keeps for `reftramo`s with several copies: inputs of every analysis, so they survive a re-analysis. */
  twinPicks: readonly EjesTwinPick[];
  /** The new sections the user chose on the map for old sections no rule resolved: inputs of every analysis, as the twin picks are. */
  manualSplits: readonly EjesManualSplit[];
  /** The old sections the user marked as reviewed with no choice: UI only, never sent to the server. */
  ignoredRefs: readonly string[];
}

export type EjesWizardAction =
  | { type: "connectionChanged"; field: ConnectionField; value: string }
  | { type: "slotSchemaChanged"; key: EjesTableRole; schema: string }
  | { type: "slotTableChosen"; key: EjesTableRole; table: string; valid: boolean }
  | { type: "departmentChanged"; department: EjesDepartment | null }
  | { type: "confirmationChanged"; patch: Partial<EjesWizardState["confirmation"]> }
  | { type: "acceptChanged"; analysisKey: string; result: EjesResult | undefined; change: EjesAcceptChange }
  | { type: "pointChoicesChanged"; analysisKey: string; result: EjesResult | undefined; change: EjesPointChoicesChange }
  | { type: "renameChoiceChanged"; analysisKey: string; result: EjesResult | undefined; idcalle: string; name: string | null }
  | { type: "twinPickChanged"; change: EjesTwinPickChange }
  | { type: "manualSplitChanged"; change: EjesManualSplitChange }
  | { type: "manualSplitIgnoredChanged"; change: EjesIgnoredRefChange }
  | { type: "next" }
  | { type: "back" }
  | { type: "goTo"; step: EjesStep }
  | { type: "manualSplitsDropped"; oldRefs: readonly string[] }
  | { type: "runStarted"; carried: EjesAcceptance | null }
  | { type: "reset" };

const STEP_ORDER: readonly EjesStep[] = [EjesStep.CONNECTION, EjesStep.TABLES, EjesStep.REVIEW, EjesStep.RESULT];

const DEFAULT_PORT = "5432";

const MESSAGES = {
  schema: "Indique el esquema de cada tabla.",
  table: "Elija una tabla para cada rol.",
  distinct: "Las tablas elegidas deben ser distintas: no repita el mismo esquema y nombre.",
  invalid: "Alguna tabla tiene columnas faltantes o ambiguas.",
} as const;

const isBlank = (value: string): boolean => value.trim() === "";

const mapSlots = (build: (role: EjesTableRole) => EjesSlotDraft): Record<EjesTableRole, EjesSlotDraft> =>
  Object.fromEntries(EJES_ROLES.map((role) => [role, build(role)])) as Record<EjesTableRole, EjesSlotDraft>;

function initialEjesWizardState(): EjesWizardState {
  return {
    step: EjesStep.CONNECTION,
    connection: { host: "", port: DEFAULT_PORT, db_name: "", user: "", password: "" },
    slots: mapSlots((role) => ({ ...EJES_DEFAULT_TABLES[role], valid: false })),
    department: null,
    confirmation: { password: "" },
    acceptance: null,
    twinPicks: [],
    manualSplits: [],
    ignoredRefs: [],
  };
}

/** The wizard opens on the connection step when no run exists, otherwise on the result step. */
export function initialEjesWizardStateFor(snapshot: EjesRunSnapshot): EjesWizardState {
  const seeded = initialEjesWizardState();
  return snapshot.phase === RunPhase.IDLE ? seeded : { ...seeded, step: EjesStep.RESULT };
}

/** Names already chosen in the same schema by another role: a table cannot repeat them. */
export function excludedEjesTablesOf(state: EjesWizardState): Record<EjesTableRole, string[]> {
  const excludedAt = (ownKey: EjesTableRole): string[] => {
    const own = state.slots[ownKey];
    const names = EJES_ROLES.filter((key) => key !== ownKey && state.slots[key].schema.trim() === own.schema.trim())
      .map((key) => state.slots[key].table.trim())
      .filter((name) => name !== "");
    return [...new Set(names)];
  };
  return Object.fromEntries(EJES_ROLES.map((key) => [key, excludedAt(key)])) as Record<EjesTableRole, string[]>;
}

function tablesBlockingReason(state: EjesWizardState): string | null {
  const slots = EJES_ROLES.map((key) => state.slots[key]);
  if (slots.some((slot) => isBlank(slot.schema))) return MESSAGES.schema;
  if (slots.some((slot) => isBlank(slot.table))) return MESSAGES.table;
  const names = slots.map((slot) => `${slot.schema.trim()}.${slot.table.trim()}`);
  if (new Set(names).size !== names.length) return MESSAGES.distinct;
  if (slots.some((slot) => !slot.valid)) return MESSAGES.invalid;
  return null;
}

export function blockingReason(state: EjesWizardState): string | null {
  switch (state.step) {
    case EjesStep.CONNECTION:
      return connectionBlockingReason(state.connection);
    case EjesStep.TABLES:
      return tablesBlockingReason(state);
    default:
      return null;
  }
}

export const runBlockedReason = (state: EjesWizardState): string | null =>
  connectionBlockingReason(state.connection) ?? tablesBlockingReason(state);

/** The dry run (Analizar) with the twin picks and manual splits: the analysis sees the choices the load will. */
export const ejesAnalysisRequestOf = (state: EjesWizardState): EjesStartRequest => ({
  ...toEjesStartRequest(state, { dryRun: true }),
  accepted: {
    twinPicks: state.twinPicks.map(({ ref, department, locality }) => ({ ref, department, locality })),
    manualSplits: manualSplitRequestsOf(state.manualSplits),
  },
});

export function canContinue(state: EjesWizardState): boolean {
  return (state.step === EjesStep.CONNECTION || state.step === EjesStep.TABLES) && blockingReason(state) === null;
}

export const canAnalyzeNow = (state: EjesWizardState): boolean =>
  runBlockedReason(state) === null && state.connection.password !== "";

export function toEjesStartRequest(state: EjesWizardState, flags: { dryRun: boolean }): EjesStartRequest {
  const tables = Object.fromEntries(
    EJES_ROLES.map((role) => [role, { schema: state.slots[role].schema.trim(), table: state.slots[role].table.trim() }])
  ) as EjesStartRequest["tables"];
  return { connection: trimConnection(state.connection), tables, dryRun: flags.dryRun, department: state.department };
}

/** The connection and the tables the map reads; null while the wizard holds no password. */
export function ejesGeometryMapBaseOf(state: EjesWizardState): EjesGeometryMapBase | null {
  if (state.connection.password === "") return null;
  const { tables } = toEjesStartRequest(state, { dryRun: true });
  return {
    connection: trimConnection(state.connection),
    tables: {
      [EJES_TABLE_ROLE.STAGING]: tables[EJES_TABLE_ROLE.STAGING],
      [EJES_TABLE_ROLE.ROAD_SECTION]: tables[EJES_TABLE_ROLE.ROAD_SECTION],
      [EJES_TABLE_ROLE.PADRONES]: tables[EJES_TABLE_ROLE.PADRONES],
      [EJES_TABLE_ROLE.LOCALITIES]: tables[EJES_TABLE_ROLE.LOCALITIES],
      [EJES_TABLE_ROLE.DEPARTMENTS]: tables[EJES_TABLE_ROLE.DEPARTMENTS],
    },
  };
}

/** The connection, the tables and the dry run (`jobId`) the review points of a split read; null while there is no password or no run. */
export function ejesSplitPointsBaseOf(state: EjesWizardState, jobId: string | undefined): EjesSplitPointsBase | null {
  if (state.connection.password === "" || jobId === undefined) return null;
  const { tables } = toEjesStartRequest(state, { dryRun: true });
  return {
    connection: trimConnection(state.connection),
    tables: {
      [EJES_TABLE_ROLE.STAGING]: tables[EJES_TABLE_ROLE.STAGING],
      [EJES_TABLE_ROLE.ROAD_SECTION]: tables[EJES_TABLE_ROLE.ROAD_SECTION],
      [EJES_TABLE_ROLE.ACCESS_POINT]: tables[EJES_TABLE_ROLE.ACCESS_POINT],
      [EJES_TABLE_ROLE.ADDRESS]: tables[EJES_TABLE_ROLE.ADDRESS],
      [EJES_TABLE_ROLE.CIRCULATION_WAY]: tables[EJES_TABLE_ROLE.CIRCULATION_WAY],
    },
    jobId,
  };
}

const IGNORED_REASON_TEXT: Record<ManualSplitReason, string> = {
  [MANUAL_SPLIT_REASON.NOT_REMOVED]: "el tramo viejo no se quita: sigue en el archivo o se renumera",
  [MANUAL_SPLIT_REASON.PIECE_CHANGED]: "alguna pieza ya está en carto con otra geometría",
  [MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE]: "alguna pieza no está disponible: no es nueva, tiene varias copias o se renumera",
};

/** Why "Cargar ahora" is not offered for a finished analysis; null when it is or when no dry run finished. */
export function loadBlockedReasonOf(state: EjesWizardState, snapshot: EjesRunSnapshot): string | null {
  const result = snapshot.job?.result;
  if (snapshot.phase !== RunPhase.DONE || result === undefined || snapshot.plan?.dryRun !== true) return null;
  if (result.blockers.length > 0) return "El análisis tiene bloqueos: revise la lista de bloqueos del informe.";
  if (result.counts.manualSplitsIgnored > 0) {
    const detail = result.manualSplitsIgnored.map((split) => `${split.oldRef} (${IGNORED_REASON_TEXT[split.reason]})`).join(", ");
    return `${result.counts.manualSplitsIgnored} división(es) manual(es) se ignoraron: ${detail}. Quítelas o corríjalas y analice de nuevo.`;
  }
  if (state.connection.password === "") return "Falta la contraseña de la conexión: escríbala en el paso Conexión y analice de nuevo.";
  if (snapshot.plan.analysisKey !== ejesAnalysisKeyOf(ejesAnalysisRequestOf(state)))
    return "Este análisis no incluye sus elecciones actuales (twin picks, divisiones manuales) o no corresponde a la conexión, tablas o departamento: pulse «Analizar con mis elecciones».";
  return null;
}

/** "Cargar ahora" needs an analysis of this same connection, tables, twin picks and manual splits that finished with no blocker. */
export function canLoadNow(state: EjesWizardState, snapshot: EjesRunSnapshot): boolean {
  const finishedDryRun = snapshot.phase === RunPhase.DONE && snapshot.job?.result !== undefined && snapshot.plan?.dryRun === true;
  return finishedDryRun && loadBlockedReasonOf(state, snapshot) === null;
}

/** The accepted keys of the analysis on screen: none when the acceptance was made for another analysis. */
/** The finished result the accepted keys were made on: its analysis key and its job id. A new analysis is a new job, so it never matches. */
export const resultKeyOf = (snapshot: EjesRunSnapshot): string => JSON.stringify([snapshot.plan?.analysisKey ?? null, snapshot.jobId ?? null]);

/** A section resolved by hand (manual split or twin pick) is part of that choice: it is never also accepted as a plain removal or twin removal. A manual split is accepted as a split, its point choices go with it. */
export const acceptKeysOfState = (state: EjesWizardState, snapshot: EjesRunSnapshot): EjesAcceptKeys => {
  const keys = appliedKeysOf(acceptKeysOf(state.acceptance, resultKeyOf(snapshot)), state.acceptance, snapshot.job?.result);
  const resolved = new Set([...state.manualSplits.map((split) => split.oldRef), ...state.twinPicks.map((pick) => pick.ref)]);
  const free = (refs: readonly string[]): string[] => refs.filter((ref) => !resolved.has(ref));
  return { ...keys, plainRemovals: free(keys.plainRemovals), twinRemovals: free(keys.twinRemovals) };
};

export const carriedAcceptanceOfState = (state: EjesWizardState, snapshot: EjesRunSnapshot): EjesAcceptance | null => {
  const result = snapshot.job?.result;
  if (result === undefined) return state.acceptance;
  return carriedAcceptanceOf(
    {
      keys: acceptKeysOfState(state, snapshot),
      pointChoices: pointChoicesOfState(state, snapshot),
      renamedNames: renameChoicesOfState(state, snapshot),
    },
    result
  );
};

export const pointChoicesOfState = (state: EjesWizardState, snapshot: EjesRunSnapshot): readonly EjesPointChoiceKey[] => {
  const result = snapshot.job?.result;
  const stale = new Set(staleKeysOf(state.acceptance, EjesAcceptList.SPLITS, result));
  const choices = carryHoldsOn(state.acceptance, result)
    ? pointChoicesOf(state.acceptance, resultKeyOf(snapshot)).filter((choice) => !stale.has(choice.oldRef))
    : [];
  if (result === undefined || result.splits.length >= DETAIL_LIST_LIMIT) return choices;
  const rows = new Map(result.splits.map((split) => [split.oldRef, split]));
  const offered = new Map(result.splits.map((split) => [split.oldRef, new Set([...split.newRefs, ...(split.existingRefs ?? [])])]));
  return choices.filter((choice) => {
    const row = rows.get(choice.oldRef);
    return row !== undefined && row.heldReason === null && row.reviewPoints > 0 && offered.get(choice.oldRef)?.has(choice.newRef) === true;
  });
};

export const renameChoicesOfState = (state: EjesWizardState, snapshot: EjesRunSnapshot): readonly EjesRenamedNameChoice[] =>
  carryHoldsOn(state.acceptance, snapshot.job?.result)
    ? offeredRenameChoicesOf(renameChoicesOf(state.acceptance, resultKeyOf(snapshot)), snapshot.job?.result)
    : [];

/** The real-run request, its summary taken from the finished dry-run and its accepted rows; null while "Cargar ahora" is not allowed. */
export function ejesLoadRequestOf(state: EjesWizardState, snapshot: EjesRunSnapshot): EjesLoadRequest | null {
  const result = snapshot.job?.result;
  if (result === undefined || !canLoadNow(state, snapshot)) return null;
  return {
    ...toEjesStartRequest(state, { dryRun: false }),
    dryRun: false,
    accepted: acceptedRequestOf(
      acceptKeysOfState(state, snapshot),
      pointChoicesOfState(state, snapshot),
      state.twinPicks,
      state.manualSplits,
      { rows: renamedStreetRowsOf(result), choices: renameChoicesOfState(state, snapshot) }
    ),
    summary: summaryOf(result),
  };
}

const indexOfStep = (step: EjesStep): number => STEP_ORDER.indexOf(step);

function landingStepOf(state: EjesWizardState, target: EjesStep): EjesStep {
  const from = indexOfStep(state.step);
  const to = indexOfStep(target);
  if (to <= from) return target;
  const limit = Math.min(to, indexOfStep(EjesStep.REVIEW));
  for (let index = from; index < limit; index++) {
    const step = STEP_ORDER[index];
    if (!canContinue({ ...state, step })) return step;
  }
  return target;
}

function moveTo(state: EjesWizardState, step: EjesStep): EjesWizardState {
  return { ...state, step: landingStepOf(state, step) };
}

const stepAfter = (step: EjesStep, delta: number): EjesStep => STEP_ORDER[indexOfStep(step) + delta] ?? step;

const withoutAnalysisInputs = (state: EjesWizardState): EjesWizardState => ({
  ...state,
  acceptance: null,
  twinPicks: [],
  manualSplits: [],
  ignoredRefs: [],
});

const withoutDependents = (state: EjesWizardState): EjesWizardState =>
  withoutAnalysisInputs({
    ...state,
    slots: mapSlots((role) => ({ ...state.slots[role], valid: false })),
  });

/** A manual choice clears the ignore mark of its old section, when the choice was stored (the request limit may refuse it). */
function manualSplitChangedOf(state: EjesWizardState, change: EjesManualSplitChange): EjesWizardState {
  const manualSplits = manualSplitsAfter(state.manualSplits, change);
  const stored = change.newRefs !== null && manualSplitOf(manualSplits, change.oldRef) !== undefined;
  const ignoredRefs = stored ? ignoredRefsAfter(state.ignoredRefs, { oldRef: change.oldRef, ignored: false }) : state.ignoredRefs;
  return { ...state, manualSplits, ignoredRefs };
}

/** Ignoring an old section clears its manual choice: the two marks never coexist. */
function manualSplitIgnoredChangedOf(state: EjesWizardState, change: EjesIgnoredRefChange): EjesWizardState {
  const manualSplits = change.ignored ? manualSplitsAfter(state.manualSplits, { oldRef: change.oldRef, newRefs: null }) : state.manualSplits;
  return { ...state, manualSplits, ignoredRefs: ignoredRefsAfter(state.ignoredRefs, change) };
}

function connectionReducer(state: EjesWizardState, field: ConnectionField, value: string): EjesWizardState {
  const connection = { ...state.connection, [field]: value };
  if (field === "password") return { ...state, connection };
  return withoutDependents({ ...state, connection });
}

export function ejesWizardReducer(state: EjesWizardState, action: EjesWizardAction): EjesWizardState {
  switch (action.type) {
    case "connectionChanged":
      return connectionReducer(state, action.field, action.value);
    case "slotSchemaChanged":
      return withoutAnalysisInputs({
        ...state,
        slots: { ...state.slots, [action.key]: { schema: action.schema, table: "", valid: false } },
      });
    case "slotTableChosen":
      return withoutAnalysisInputs({
        ...state,
        slots: { ...state.slots, [action.key]: { ...state.slots[action.key], table: action.table, valid: action.valid } },
      });
    case "departmentChanged":
      return withoutAnalysisInputs({ ...state, department: action.department });
    case "confirmationChanged":
      return { ...state, confirmation: { ...state.confirmation, ...action.patch } };
    case "acceptChanged":
      return { ...state, acceptance: acceptanceAfter(materializedAcceptance(state.acceptance, action.result), action.analysisKey, action.change) };
    case "pointChoicesChanged":
      return { ...state, acceptance: pointChoicesAfter(materializedAcceptance(state.acceptance, action.result), action.analysisKey, action.change) };
    case "renameChoiceChanged":
      return {
        ...state,
        acceptance: renameChoiceAfter(materializedAcceptance(state.acceptance, action.result), action.analysisKey, {
          idcalle: action.idcalle,
          name: action.name,
        }),
      };
    case "twinPickChanged":
      return { ...state, twinPicks: twinPicksAfter(state.twinPicks, action.change) };
    case "manualSplitChanged":
      return manualSplitChangedOf(state, action.change);
    case "manualSplitIgnoredChanged":
      return manualSplitIgnoredChangedOf(state, action.change);
    case "next":
      return canContinue(state) ? moveTo(state, stepAfter(state.step, 1)) : state;
    case "back":
      return moveTo(state, stepAfter(state.step, -1));
    case "goTo":
      return moveTo(state, action.step);
    case "manualSplitsDropped":
      return { ...state, manualSplits: state.manualSplits.filter((split) => !action.oldRefs.includes(split.oldRef)) };
    case "runStarted":
      return { ...state, step: EjesStep.RESULT, acceptance: action.carried };
    case "reset":
      return initialEjesWizardState();
  }
}
