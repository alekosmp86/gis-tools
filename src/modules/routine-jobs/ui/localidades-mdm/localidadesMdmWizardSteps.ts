import { ChartColumn, ClipboardCheck, FileSpreadsheet, Plug, Table2 } from "lucide-react";
import type { WizardStepDef } from "@/ui-kit/types/ui";
import { LOCALIDADES_MDM_STAGE, type LocalidadesMdmStage } from "../../jobs/localidades-mdm/constants";
import {
  canContinue,
  LocalidadesMdmStep,
  stepOrderOf,
  type LocalidadesMdmWizardState,
} from "./localidadesMdmWizardState";
import { LOCALIDADES_TITLES } from "./localidadesMdmTexts";

interface StepDef {
  step: LocalidadesMdmStep;
  title: string;
  subtitle: string;
  icon: WizardStepDef["icon"];
}

const TABLES_SUBTITLE: Record<LocalidadesMdmStage, string> = {
  [LOCALIDADES_MDM_STAGE.CATALOG]: "La tabla de staging y la tabla final de localidades, con su esquema.",
  [LOCALIDADES_MDM_STAGE.UNMAPPED]: "La tabla sin mapeo, la tabla final, las dos vistas de geometría y las fuentes de geometría.",
};

const STEP_DEFS: Record<LocalidadesMdmStep, StepDef> = {
  [LocalidadesMdmStep.CONNECTION]: {
    step: LocalidadesMdmStep.CONNECTION,
    title: LOCALIDADES_TITLES.connection,
    subtitle: "Etapa, servidor, base de datos y usuario. La contraseña no se guarda en el perfil.",
    icon: Plug,
  },
  [LocalidadesMdmStep.FILES]: {
    step: LocalidadesMdmStep.FILES,
    title: LOCALIDADES_TITLES.files,
    subtitle: "El catálogo y la asignación de códigos que envía el equipo MDM.",
    icon: FileSpreadsheet,
  },
  [LocalidadesMdmStep.TABLES]: {
    step: LocalidadesMdmStep.TABLES,
    title: LOCALIDADES_TITLES.tables,
    subtitle: "",
    icon: Table2,
  },
  [LocalidadesMdmStep.REVIEW]: {
    step: LocalidadesMdmStep.REVIEW,
    title: LOCALIDADES_TITLES.review,
    subtitle: "Revise el resumen, analice y, si no hay bloqueos, cargue.",
    icon: ClipboardCheck,
  },
  [LocalidadesMdmStep.RESULT]: {
    step: LocalidadesMdmStep.RESULT,
    title: LOCALIDADES_TITLES.result,
    subtitle: "Progreso de la ejecución y su informe.",
    icon: ChartColumn,
  },
};

const stepIdsOf = (stage: LocalidadesMdmStage): LocalidadesMdmStep[] => [...stepOrderOf(stage)];

export const localidadesMdmStepIdOf = (step: LocalidadesMdmStep, stage: LocalidadesMdmStage): number =>
  stepIdsOf(stage).indexOf(step) + 1;

export const localidadesMdmStepOfId = (id: number, stage: LocalidadesMdmStage): LocalidadesMdmStep =>
  stepIdsOf(stage)[id - 1] ?? LocalidadesMdmStep.CONNECTION;

const subtitleOf = (step: LocalidadesMdmStep, stage: LocalidadesMdmStage): string =>
  step === LocalidadesMdmStep.TABLES ? TABLES_SUBTITLE[stage] : STEP_DEFS[step].subtitle;

export function buildLocalidadesMdmWizardSteps(state: LocalidadesMdmWizardState): WizardStepDef[] {
  const currentId = localidadesMdmStepIdOf(state.step, state.stage);
  return stepIdsOf(state.stage).map((step, index) => {
    const def = STEP_DEFS[step];
    return {
      id: index + 1,
      title: def.title,
      subtitle: subtitleOf(step, state.stage),
      icon: def.icon,
      content: null,
      canProceed: index + 1 === currentId && canContinue(state),
    };
  });
}
