import { describe, expect, it } from "vitest";
import {
  CATALOG_TABLE_ROLES,
  LOCALIDADES_DEFAULT_TABLES,
  LOCALIDADES_MDM_STAGE,
  type LocalidadesMdmTableRole,
} from "@/modules/routine-jobs/jobs/localidades-mdm/constants";
import { RunPhase } from "@/modules/routine-jobs/ui/shared/jobRunStore";
import type { LocalidadesMdmRunSnapshot } from "@/modules/routine-jobs/ui/shared/localidadesMdmRunStore";
import {
  canLoadNow,
  initialLocalidadesMdmWizardStateFor,
  localidadesMdmWizardReducer,
  stepOrderOf,
  LocalidadesMdmStep,
  type LocalidadesMdmWizardAction,
  type LocalidadesMdmWizardState,
} from "@/modules/routine-jobs/ui/localidades-mdm/localidadesMdmWizardState";
import { buildLocalidadesMdmWizardSteps } from "@/modules/routine-jobs/ui/localidades-mdm/localidadesMdmWizardSteps";
import { LOCALIDADES_TITLES } from "@/modules/routine-jobs/ui/localidades-mdm/localidadesMdmTexts";

const PASSWORD = "Loc-wiz!9";

const reduce = (state: LocalidadesMdmWizardState, ...actions: LocalidadesMdmWizardAction[]): LocalidadesMdmWizardState =>
  actions.reduce((current, action) => localidadesMdmWizardReducer(current, action), state);

const initial = (): LocalidadesMdmWizardState =>
  initialLocalidadesMdmWizardStateFor({ phase: RunPhase.IDLE } as LocalidadesMdmRunSnapshot);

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
    (role: LocalidadesMdmTableRole): LocalidadesMdmWizardAction => ({
      type: "slotTableChosen",
      key: role,
      table: LOCALIDADES_DEFAULT_TABLES[role].table,
      valid: true,
    })
  ),
];

describe("localidades MDM wizard (LM-19)", () => {
  it("should skip the Archivos step for the unmapped stage and keep the other steps in order", () => {
    const unmapped = reduce(initial(), { type: "stageChanged", stage: LOCALIDADES_MDM_STAGE.UNMAPPED });
    const steps = buildLocalidadesMdmWizardSteps(unmapped);

    expect(stepOrderOf(LOCALIDADES_MDM_STAGE.UNMAPPED)).toEqual([
      LocalidadesMdmStep.CONNECTION,
      LocalidadesMdmStep.TABLES,
      LocalidadesMdmStep.REVIEW,
      LocalidadesMdmStep.RESULT,
    ]);
    expect(steps.map((step) => step.title)).toEqual([
      LOCALIDADES_TITLES.connection,
      LOCALIDADES_TITLES.tables,
      LOCALIDADES_TITLES.review,
      LOCALIDADES_TITLES.result,
    ]);
    expect(buildLocalidadesMdmWizardSteps(initial()).map((step) => step.title)).toContain(LOCALIDADES_TITLES.files);
  });

  it("should enable Cargar ahora only with the password typed again and the confirmation checked", () => {
    const ready = reduce(initial(), ...catalogReadyActions());

    expect(canLoadNow(ready)).toBe(false);
    expect(canLoadNow(reduce(ready, { type: "confirmationChanged", patch: { password: PASSWORD } }))).toBe(false);
    expect(canLoadNow(reduce(ready, { type: "confirmationChanged", patch: { acknowledged: true } }))).toBe(false);

    const confirmed = reduce(ready, { type: "confirmationChanged", patch: { password: PASSWORD, acknowledged: true } });
    expect(canLoadNow(confirmed)).toBe(true);
    expect(canLoadNow(reduce(confirmed, { type: "confirmationChanged", patch: { password: "otra" } }))).toBe(false);
  });
});
