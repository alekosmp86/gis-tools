import { describe, expect, it } from "vitest";
import {
  CATALOG_TABLE_ROLES,
  LOCALIDADES_DEFAULT_TABLES,
  LOCALIDADES_MDM_STAGE,
  LOCALIDADES_MDM_TABLE_ROLE,
  UNMAPPED_TABLE_ROLES,
  type LocalidadesMdmTableRole,
} from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import { RunPhase } from "@/modules/routine-jobs/ui/shared/jobRunStore";
import type { LocalidadesMdmRunSnapshot } from "@/modules/routine-jobs/ui/shared/localidadesMdmRunStore";
import {
  canLoadNow,
  initialLocalidadesMdmWizardStateFor,
  initialLocalidadesMdmWizardState,
  LocalidadesMdmStep,
  localidadesMdmWizardReducer,
  type LocalidadesMdmWizardAction,
  type LocalidadesMdmWizardState,
} from "@/modules/routine-jobs/ui/localidades-mdm/localidadesMdmWizardState";

const PASSWORD = "Loc-wiz!9";
const CATALOG = LOCALIDADES_MDM_STAGE.CATALOG;
const UNMAPPED = LOCALIDADES_MDM_STAGE.UNMAPPED;

const reduce = (state: LocalidadesMdmWizardState, ...actions: LocalidadesMdmWizardAction[]): LocalidadesMdmWizardState =>
  actions.reduce((current, action) => localidadesMdmWizardReducer(current, action), state);

const initial = (): LocalidadesMdmWizardState =>
  initialLocalidadesMdmWizardState();

const connectionActions: LocalidadesMdmWizardAction[] = [
  { type: "connectionChanged", field: "host", value: "db.local" },
  { type: "connectionChanged", field: "db_name", value: "gis" },
  { type: "connectionChanged", field: "user", value: "gis_user" },
  { type: "connectionChanged", field: "password", value: PASSWORD },
];

const catalogReadyActions = (): LocalidadesMdmWizardAction[] => [
  ...connectionActions,
  { type: "sourceRead", key: "catalog", draft: { fileName: "LocalityCatalog.xlsx", rows: [{ code: "AAAAA", name: "Alfa", isoCode: "AA" }] } },
  { type: "sourceRead", key: "mapping", draft: { fileName: "LocalityMapping.xlsx", rows: [{ code: "AAAAA", system: "ACM", systemCode: 1 }] } },
  ...CATALOG_TABLE_ROLES.map(
    (role: LocalidadesMdmTableRole): LocalidadesMdmWizardAction => ({ type: "slotTableChosen", key: role, table: LOCALIDADES_DEFAULT_TABLES[role].table, valid: true })
  ),
];

const CHOSEN = { source: "ine", id: "4", code: "BBBBB", name: "Alfa Centro", department: "Montevideo" } as const;

const choose = (code: string): LocalidadesMdmWizardAction => ({ type: "choiceChosen", code, candidate: CHOSEN });

describe("localidades MDM wizard stages (LG-21)", () => {
  it("should show the stage list only after the connection is confirmed with a complete connection and password", () => {
    const typed = reduce(initial(), ...connectionActions);

    expect(typed.connected).toBe(false);
    expect(reduce(typed, { type: "connectionConfirmed" }).connected).toBe(true);
  });

  it("should restore the choices of a stage when it is closed and opened again", () => {
    const reopened = reduce(
      initial(),
      ...connectionActions,
      { type: "stageOpened", stage: UNMAPPED },
      choose("BBBBB"),
      { type: "stageClosed" },
      { type: "stageOpened", stage: UNMAPPED }
    );

    expect(reopened.choices).toEqual({ BBBBB: CHOSEN });
  });

  it("should open the other stage with its own choices, not the ones of the stage left", () => {
    const catalog = reduce(
      initial(),
      ...connectionActions,
      { type: "stageOpened", stage: UNMAPPED },
      choose("BBBBB"),
      { type: "stageClosed" },
      { type: "stageOpened", stage: CATALOG }
    );

    expect(catalog.stage).toBe(CATALOG);
    expect(catalog.choices).toEqual({});
  });

  it("should share the table slots across stages", () => {
    const shared = reduce(
      initial(),
      ...connectionActions,
      { type: "stageOpened", stage: UNMAPPED },
      { type: "slotTableChosen", key: LOCALIDADES_MDM_TABLE_ROLE.UNIDADES, table: "otra_unidades", valid: true },
      { type: "stageClosed" },
      { type: "stageOpened", stage: CATALOG }
    );

    expect(shared.slots[LOCALIDADES_MDM_TABLE_ROLE.UNIDADES].table).toBe("otra_unidades");
    expect(shared.slots[LOCALIDADES_MDM_TABLE_ROLE.STAGING].table).toBe(LOCALIDADES_DEFAULT_TABLES[LOCALIDADES_MDM_TABLE_ROLE.STAGING].table);
  });

  it("should not restore the confirmation typed in a stage when it is opened again", () => {
    const reopened = reduce(
      initial(),
      ...connectionActions,
      { type: "stageOpened", stage: UNMAPPED },
      { type: "confirmationChanged", patch: { password: PASSWORD, acknowledged: true } },
      { type: "stageClosed" },
      { type: "stageOpened", stage: UNMAPPED }
    );

    expect(reopened.confirmation).toEqual({ password: "", acknowledged: false });
  });

  it("should clear the connection, the stages and their saved state when the connection is reset", () => {
    const working = reduce(
      initial(),
      ...connectionActions,
      { type: "connectionConfirmed" },
      { type: "stageOpened", stage: UNMAPPED },
      choose("BBBBB"),
      { type: "stageClosed" }
    );

    expect(reduce(working, { type: "connectionReset" })).toEqual(initial());
  });

  it("should reset only the current stage, keeping the connection and the other stage's choices", () => {
    const working = reduce(
      initial(),
      ...connectionActions,
      { type: "connectionConfirmed" },
      { type: "stageOpened", stage: UNMAPPED },
      choose("BBBBB"),
      { type: "stageClosed" },
      { type: "stageOpened", stage: CATALOG },
      choose("CCCCC")
    );
    const reset = reduce(working, { type: "reset" });
    const unmapped = reduce(reset, { type: "stageClosed" }, { type: "stageOpened", stage: UNMAPPED });

    expect(reset.choices).toEqual({});
    expect(reset.connection).toEqual(working.connection);
    expect(reset.connected).toBe(true);
    expect(unmapped.choices).toEqual({ BBBBB: CHOSEN });
  });

  it("should enable Cargar ahora only with the password, the confirmation, a source name for the shapefile and a shape analysis of its current mapping", () => {
    const ready = reduce(initial(), ...catalogReadyActions(), { type: "confirmationChanged", patch: { password: PASSWORD, acknowledged: true } });
    const withShape = reduce(ready, { type: "shapeLoaded", draft: { fileName: "x.shp", srid: 32721, attributes: ["cloc_iso"], records: [], dropped: 0 } });
    const labelled = reduce(withShape, { type: "shapePatched", patch: { label: "Correo" } });
    const analysed = reduce(labelled, { type: "analysisRequested" });

    expect(canLoadNow(ready)).toBe(true);
    expect(canLoadNow(withShape)).toBe(false);
    expect(canLoadNow(labelled)).toBe(false);
    expect(canLoadNow(analysed)).toBe(true);
  });

  it("should open on the result of a run that exists and on the first step of a stage when no run exists", () => {
    const running = initialLocalidadesMdmWizardStateFor({
      phase: RunPhase.RUNNING,
      plan: { localidadesMdmStage: LOCALIDADES_MDM_STAGE.UNMAPPED },
    } as unknown as LocalidadesMdmRunSnapshot);
    const idle = initialLocalidadesMdmWizardStateFor({ phase: RunPhase.IDLE } as unknown as LocalidadesMdmRunSnapshot);

    expect(running).toMatchObject({ stage: UNMAPPED, runStage: UNMAPPED, opened: true, step: LocalidadesMdmStep.RESULT });
    expect(idle).toMatchObject({ opened: false, runStage: null });
  });
});
