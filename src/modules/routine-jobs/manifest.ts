import { defineModuleEndpoints } from "@/core/modules/defineModuleEndpoints";
import { definePageContributions } from "@/core/modules/definePageContributions";
import { UiSlot } from "@/ui-kit/modules/contracts";
import type { AppModuleManifest } from "@/ui-kit/modules/contracts";
import routeDeclarations from "./module.routes.json";
import { createRoutineJobsHandlers } from "./api/handlers";
import { createActualizarPadronHandlers } from "./api/actualizarPadronHandlers";
import { readActualizarGeometryMap } from "./api/actualizarGeometryMap";
import { createCargarLocalidadesHandlers } from "./api/cargarLocalidadesHandlers";
import { createUnidadTerritorialHandlers } from "./api/unidadTerritorialHandlers";
import { createEjesIdeHandlers } from "./api/ejes-ide/ejesIdeHandlers";
import { readEjesIdeGeometryMap } from "./api/ejes-ide/ejesGeometryMap";
import { readEjesIdeSplitPoints } from "./api/ejes-ide/ejesSplitPoints";
import { createCentrosAnepHandlers } from "./api/centrosAnepHandlers";
import { createPlanFtthHandlers } from "./api/planFtthHandlers";
import { createLocalidadesMdmHandlers } from "./api/localidadesMdmHandlers";
import { readLocalidadesMdmCandidateGeometry, readLocalidadesMdmCandidates } from "./api/localidadesMdmCandidates";
import { RoutineJobsDashboard } from "./ui/dashboard/RoutineJobsDashboard";
import { RoutineJobsHomeCard } from "./ui/dashboard/RoutineJobsHomeCard";

/**
 * The routine jobs module: a shell for recurring database jobs, one wizard per job.
 *
 * Its first job is "Cargar padrones". It owns the page at /tools/m/routine-jobs (the job list and
 * the wizard), a card in the home grid, a navigation entry and its wiki.
 */
const handlers = createRoutineJobsHandlers();
const actualizarHandlers = createActualizarPadronHandlers();
const localidadesHandlers = createCargarLocalidadesHandlers();
const unidadHandlers = createUnidadTerritorialHandlers();
const ejesIdeHandlers = createEjesIdeHandlers();
const centrosHandlers = createCentrosAnepHandlers();
const planFtthHandlers = createPlanFtthHandlers();
const localidadesMdmHandlers = createLocalidadesMdmHandlers();

export const routineJobsModule: AppModuleManifest = {
  id: routeDeclarations.moduleId,
  name: "Trabajos de rutina",
  description:
    "Trabajos de base de datos recurrentes. Primer trabajo: cargar el padrón a partir de las tablas catastrales rural y urbana.",
  wiki: { contentDir: "src/modules/routine-jobs/wiki" },
  endpoints: defineModuleEndpoints(routeDeclarations, {
    "POST catalog/tables": handlers.listTables,
    "POST catalog/columns": handlers.listColumns,
    "POST cargar-padrones/start": handlers.startCargarPadrones,
    "GET cargar-padrones/status": handlers.readCargarPadronesStatus,
    "POST actualizar-padron/start": actualizarHandlers.startActualizarPadron,
    "GET actualizar-padron/status": actualizarHandlers.readActualizarPadronStatus,
    "GET actualizar-padron/backup": actualizarHandlers.downloadActualizarPadronBackup,
    "GET actualizar-padron/pending-csv": actualizarHandlers.downloadActualizarPendingCsv,
    "POST actualizar-padron/geometries": readActualizarGeometryMap,
    "POST cargar-localidades/start": localidadesHandlers.startCargarLocalidades,
    "GET cargar-localidades/status": localidadesHandlers.readCargarLocalidadesStatus,
    "POST unidad-territorial/start": unidadHandlers.startUnidadTerritorial,
    "GET unidad-territorial/status": unidadHandlers.readUnidadTerritorialStatus,
    "POST ejes-ide/start": ejesIdeHandlers.startEjesIde,
    "GET ejes-ide/status": ejesIdeHandlers.readEjesIdeStatus,
    "POST ejes-ide/geometry-map": readEjesIdeGeometryMap,
    "POST ejes-ide/split-points": readEjesIdeSplitPoints,
    "POST centros-anep/start": centrosHandlers.startCentrosAnep,
    "GET centros-anep/status": centrosHandlers.readCentrosAnepStatus,
    "POST plan-ftth/start": planFtthHandlers.startPlanFtth,
    "GET plan-ftth/status": planFtthHandlers.readPlanFtthStatus,
    "GET plan-ftth/kml": planFtthHandlers.downloadPlanFtthKml,
    "POST localidades-mdm/start": localidadesMdmHandlers.startLocalidadesMdm,
    "GET localidades-mdm/status": localidadesMdmHandlers.readLocalidadesMdmStatus,
    "POST localidades-mdm/candidates": readLocalidadesMdmCandidates,
    "POST localidades-mdm/candidate-geometry": readLocalidadesMdmCandidateGeometry,
  }),
  pages: definePageContributions(routeDeclarations, {
    "": RoutineJobsDashboard,
  }),
  navigation: [
    {
      label: "Trabajos de rutina",
      href: "/tools/m/routine-jobs",
      iconName: "CalendarClock",
      order: 110,
    },
  ],
  ui: [
    {
      slot: UiSlot.HOME_TOOL_GRID,
      id: "routine-jobs.card",
      order: 110,
      Component: RoutineJobsHomeCard,
    },
  ],
};
