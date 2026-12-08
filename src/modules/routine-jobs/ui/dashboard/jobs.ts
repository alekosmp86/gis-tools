export interface RoutineJob {
  id: string;
  title: string;
  description: string;
}

export const MONTHLY_CARTO_JOB_ID = "actualizacion-mensual-carto";
/** @deprecated Replaced by ejes-ide. Not listed any more; remove it with the old job. */
export const EJES_CALLES_JOB_ID = "ejes-calles";
export const EJES_IDE_JOB_ID = "ejes-ide";
export const CENTROS_ANEP_JOB_ID = "centros-anep";
export const PLAN_FTTH_JOB_ID = "plan-ftth";

export const ROUTINE_JOBS: readonly RoutineJob[] = [
  {
    id: MONTHLY_CARTO_JOB_ID,
    title: "Carga de padrones",
    description:
      "Carga mensual de padrones y actualización de carto, en etapas ordenadas. Abra cada etapa y revise su informe antes de seguir.",
  },
  {
    id: EJES_IDE_JOB_ID,
    title: "Carga de ejes de calles",
    description:
      "Analiza los ejes de vía del WFS de IDEuy cargados en la tabla de paso ide_ejes_tramos y los compara con los tramos de calle de carto, sin modificar ninguna tabla.",
  },
  {
    id: CENTROS_ANEP_JOB_ID,
    title: "Carga de centros ANEP",
    description:
      "Reemplaza los centros educativos de ANEP de carto con los de la tabla de paso, que se carga antes desde el shapefile del WFS de IDEuy.",
  },
  {
    id: PLAN_FTTH_JOB_ID,
    title: "Carga Plan FTTH (KML)",
    description:
      "Carga el plan FTTH desde un archivo KML en la tabla planftth<año> del esquema elegido. Cada carga real reemplaza su contenido; el análisis no modifica nada.",
  },
];
