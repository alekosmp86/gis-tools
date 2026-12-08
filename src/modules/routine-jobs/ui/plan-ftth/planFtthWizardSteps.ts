import { ChartColumn, ClipboardCheck, FileUp, Play, Plug } from "lucide-react";
import type { WizardStepDef } from "@/ui-kit/types/ui";
import { canContinue, PlanFtthStep, type PlanFtthWizardState } from "./planFtthWizardState";
import { PLAN_FTTH_TITLES } from "./planFtthTexts";

interface StepDef {
  step: PlanFtthStep;
  title: string;
  subtitle: string;
  icon: WizardStepDef["icon"];
}

const STEP_DEFS: readonly StepDef[] = [
  {
    step: PlanFtthStep.CONNECTION,
    title: PLAN_FTTH_TITLES.connection,
    subtitle: "Servidor, base de datos, usuario y esquema de la tabla. La contraseña no se guarda en el perfil.",
    icon: Plug,
  },
  {
    step: PlanFtthStep.FILE,
    title: PLAN_FTTH_TITLES.file,
    subtitle: "El KML del plan y el año de la tabla.",
    icon: FileUp,
  },
  {
    step: PlanFtthStep.REVIEW,
    title: PLAN_FTTH_TITLES.review,
    subtitle: "Revise el resumen, analice y, si no hay bloqueos, cargue.",
    icon: ClipboardCheck,
  },
  {
    step: PlanFtthStep.RUN,
    title: PLAN_FTTH_TITLES.run,
    subtitle: "Progreso de la ejecución.",
    icon: Play,
  },
  {
    step: PlanFtthStep.RESULT,
    title: PLAN_FTTH_TITLES.result,
    subtitle: "Tabla, filas, placemarks, avisos y bloqueos.",
    icon: ChartColumn,
  },
];

export const planFtthStepIdOf = (step: PlanFtthStep): number => STEP_DEFS.findIndex((def) => def.step === step) + 1;

export const planFtthStepOfId = (id: number): PlanFtthStep => STEP_DEFS[id - 1]?.step ?? PlanFtthStep.CONNECTION;

export function buildPlanFtthWizardSteps(state: PlanFtthWizardState): WizardStepDef[] {
  const currentId = planFtthStepIdOf(state.step);
  return STEP_DEFS.map((def, index) => ({
    id: index + 1,
    title: def.title,
    subtitle: def.subtitle,
    icon: def.icon,
    content: null,
    canProceed: index + 1 === currentId && canContinue(state),
  }));
}
