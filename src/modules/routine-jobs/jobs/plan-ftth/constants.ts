export const PLAN_FTTH_COLUMN = {
  ID: "id",
  CONCA: "conca",
  EDIFICIO: "edificio",
  CABLE: "cable",
  CD_ZONA: "cd_zona",
  PLAN: "plan",
  FUENTE_GEOM: "fuente_geom",
  GEOM: "geom",
  FECHA_ACTUALIZACION: "fecha_actualizacion",
} as const;

export const PLAN_FTTH_TEXT_LIMITS: Readonly<Record<string, number>> = {
  [PLAN_FTTH_COLUMN.CONCA]: 30,
  [PLAN_FTTH_COLUMN.EDIFICIO]: 10,
  [PLAN_FTTH_COLUMN.CABLE]: 3,
  [PLAN_FTTH_COLUMN.CD_ZONA]: 20,
  [PLAN_FTTH_COLUMN.PLAN]: 10,
  [PLAN_FTTH_COLUMN.FUENTE_GEOM]: 100,
};

export const PLAN_FTTH_TEXT_COLUMNS: readonly string[] = Object.keys(PLAN_FTTH_TEXT_LIMITS);

export const PLAN_FTTH_LOADED_COLUMNS: readonly string[] = [...PLAN_FTTH_TEXT_COLUMNS, PLAN_FTTH_COLUMN.GEOM];

export const PLAN_FTTH_REQUIRED_COLUMNS: readonly string[] = Object.values(PLAN_FTTH_COLUMN);

export const PLAN_FTTH_TABLE_PREFIX = "planftth";
export const PLAN_FTTH_SEQUENCE_SUFFIX = "_gid_seq";
export const PLAN_FTTH_DEFAULT_SCHEMA = "public";
export const PLAN_FTTH_SRID = 31981;
export const PLAN_FTTH_SOURCE_SRID = 4326;
export const PLAN_FTTH_FINAL_PRIVILEGES: readonly string[] = ["SELECT", "INSERT", "DELETE"];
export const PLAN_FTTH_REVERT_LABEL = "plan-ftth";
export const PLAN_FTTH_RGN_PREFIX = "RGN";
export const PLAN_FTTH_RNG_PREFIX = "RNG";
export const KML_MAX_CHARACTERS = 5 * 1024 * 1024;

export const PLAN_FTTH_CONFIRM_REQUIRED_MESSAGE =
  "Confirme la carga del plan FTTH: la tabla del año se vacía y se vuelve a llenar. Sin confirmación solo se permite el análisis.";

export const PLAN_FTTH_STEP = {
  CHECK: "Comprobar la tabla y los privilegios",
  VALIDATE: "Validar las geometrías en la base de datos",
  PREPARE_TABLE: "Preparar la tabla (crear o bloquear)",
  BACKUP: "Escribir el respaldo para revertir",
  DELETE: "Vaciar la tabla",
  INSERT: "Insertar los placemarks",
  ANALYZE: "Actualizar estadísticas (ANALYZE)",
  EXPORT: "Generar el KML",
  COMMIT: "Confirmar cambios",
  ROLLBACK: "Deshacer los cambios del análisis",
} as const;
