export const LOCALIDADES_MDM_STAGE = {
  CATALOG: "catalog",
  UNMAPPED: "unmapped",
} as const;

export type LocalidadesMdmStage = (typeof LOCALIDADES_MDM_STAGE)[keyof typeof LOCALIDADES_MDM_STAGE];

export const LOCALIDADES_MDM_TABLE_ROLE = {
  STAGING: "localidades-mdm-staging",
  FINAL: "localidades-mdm-final",
  SIN_MAPEO: "localidades-mdm-sin-mapeo",
  VIEW_OFICIAL: "localidades-mdm-view-oficial",
  VIEW_NO_OFICIAL: "localidades-mdm-view-no-oficial",
  UNIDADES: "localidades-mdm-unidades",
  CORREO: "localidades-mdm-correo",
  VIEW_UNIFICADA: "localidades-mdm-view-unificada",
  VIEW_FULL: "localidades-mdm-view-full",
} as const;

export type LocalidadesMdmTableRole = (typeof LOCALIDADES_MDM_TABLE_ROLE)[keyof typeof LOCALIDADES_MDM_TABLE_ROLE];

export const CATALOG_TABLE_ROLES = [LOCALIDADES_MDM_TABLE_ROLE.STAGING, LOCALIDADES_MDM_TABLE_ROLE.FINAL] as const;

export type CatalogTableRole = (typeof CATALOG_TABLE_ROLES)[number];

export const UNMAPPED_TABLE_ROLES = [
  LOCALIDADES_MDM_TABLE_ROLE.FINAL,
  LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_OFICIAL,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_NO_OFICIAL,
  LOCALIDADES_MDM_TABLE_ROLE.UNIDADES,
  LOCALIDADES_MDM_TABLE_ROLE.CORREO,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_UNIFICADA,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL,
] as const;

export type UnmappedTableRole = (typeof UNMAPPED_TABLE_ROLES)[number];

export const TABLE_ROLES_BY_STAGE: Record<LocalidadesMdmStage, readonly LocalidadesMdmTableRole[]> = {
  [LOCALIDADES_MDM_STAGE.CATALOG]: CATALOG_TABLE_ROLES,
  [LOCALIDADES_MDM_STAGE.UNMAPPED]: UNMAPPED_TABLE_ROLES,
};

export const LOCALIDAD_COLUMN = {
  CODE: "code",
  NAME: "name",
  ISO_CODE: "iso_code",
  NAME_ALIAS: "name_alias",
  SYSTEM_ACM: "system_acm",
  SYSTEM_CODE_ACM: "system_code_acm",
  SYSTEM_TLK: "system_tlk",
  SYSTEM_CODE_TLK: "system_code_tlk",
  SYSTEM_TINCO: "system_tinco",
  SYSTEM_CODE_TINCO: "system_code_tinco",
  DATE_ALTA: "date_alta",
  DATE_UPDATE: "date_update",
  ID: "locality_mdm_id",
  CODIGO_CNV: "localidad_codigo_cnv",
  FUENTE_GEOMETRIA: "fuente_geometria",
  GEOMETRY: "geometry",
  UT_ISO_CODE: "ut_iso_code",
  TUT_NAME: "tut_name",
  FT_NAME: "ft_name",
  CODLOC_COR: "codloc_cor",
  FUENTE: "fuente",
  THE_GEOM: "the_geom",
} as const;

export const LOCALIDAD_DATA_COLUMNS = [
  LOCALIDAD_COLUMN.CODE,
  LOCALIDAD_COLUMN.NAME,
  LOCALIDAD_COLUMN.ISO_CODE,
  LOCALIDAD_COLUMN.NAME_ALIAS,
  LOCALIDAD_COLUMN.SYSTEM_ACM,
  LOCALIDAD_COLUMN.SYSTEM_CODE_ACM,
  LOCALIDAD_COLUMN.SYSTEM_TLK,
  LOCALIDAD_COLUMN.SYSTEM_CODE_TLK,
  LOCALIDAD_COLUMN.SYSTEM_TINCO,
  LOCALIDAD_COLUMN.SYSTEM_CODE_TINCO,
] as const;

export type LocalidadDataColumn = (typeof LOCALIDAD_DATA_COLUMNS)[number];

export const LOCALIDAD_COMPARED_COLUMNS: readonly LocalidadDataColumn[] = LOCALIDAD_DATA_COLUMNS.filter(
  (column) => column !== LOCALIDAD_COLUMN.CODE
);

export const LOCALIDAD_REVERT_COLUMNS: readonly string[] = [
  ...LOCALIDAD_COMPARED_COLUMNS,
  LOCALIDAD_COLUMN.DATE_UPDATE,
];

export const LOCALIDAD_FINAL_WRITTEN_COLUMNS: readonly string[] = [
  ...LOCALIDAD_DATA_COLUMNS,
  LOCALIDAD_COLUMN.DATE_ALTA,
  LOCALIDAD_COLUMN.DATE_UPDATE,
];

const LOCALIDAD_SYSTEM = {
  ACM: "ACM",
  TLK: "TLK",
  TINCO: "TINCO",
} as const;

export type LocalidadSystem = (typeof LOCALIDAD_SYSTEM)[keyof typeof LOCALIDAD_SYSTEM];

export const LOCALIDAD_SYSTEMS: readonly LocalidadSystem[] = Object.values(LOCALIDAD_SYSTEM);

export const SYSTEM_COLUMNS: Record<LocalidadSystem, { name: LocalidadDataColumn; code: LocalidadDataColumn }> = {
  [LOCALIDAD_SYSTEM.ACM]: { name: LOCALIDAD_COLUMN.SYSTEM_ACM, code: LOCALIDAD_COLUMN.SYSTEM_CODE_ACM },
  [LOCALIDAD_SYSTEM.TLK]: { name: LOCALIDAD_COLUMN.SYSTEM_TLK, code: LOCALIDAD_COLUMN.SYSTEM_CODE_TLK },
  [LOCALIDAD_SYSTEM.TINCO]: { name: LOCALIDAD_COLUMN.SYSTEM_TINCO, code: LOCALIDAD_COLUMN.SYSTEM_CODE_TINCO },
};

export const CATALOG_HEADER = {
  CODE: "code",
  NAME: "name",
  ISO_CODE: "isoCode",
} as const;

export const MAPPING_HEADER = {
  CODE: "code",
  SYSTEM: "system",
  SYSTEM_CODE: "systemCode",
} as const;

export const CATALOG_HEADERS: readonly string[] = Object.values(CATALOG_HEADER);

export const MAPPING_HEADERS: readonly string[] = Object.values(MAPPING_HEADER);

export const LOCALIDAD_CODE_LENGTH = 5;

export const LOCALIDAD_ISO_CODE_LENGTH = 2;

export const TERRITORIAL_UNIT_LOCALITY_NAME = "LOCALIDAD CENSAL";

export const UNMAPPED_LIST_KEY = {
  NEW: "newUnmapped",
  IN_VIEWS: "inViews",
  NOT_IN_FINAL: "notInFinal",
  GEOMETRY_INE: "geometryIne",
  GEOMETRY_CORREO: "geometryCorreo",
  GEOMETRY_NONE: "geometryNone",
  WITHOUT_CODE: "withoutCode",
} as const;

export type UnmappedListKey = (typeof UNMAPPED_LIST_KEY)[keyof typeof UNMAPPED_LIST_KEY];

export const SOURCE_COLUMN = {
  UT_ID: "ut_id",
  CORREO_ID: "id",
} as const;

const VIEW_REQUIRED_COLUMNS: readonly string[] = [LOCALIDAD_COLUMN.CODE];

const UNIDADES_REQUIRED_COLUMNS: readonly string[] = [
  LOCALIDAD_COLUMN.UT_ISO_CODE,
  LOCALIDAD_COLUMN.TUT_NAME,
  LOCALIDAD_COLUMN.FT_NAME,
  SOURCE_COLUMN.UT_ID,
  LOCALIDAD_COLUMN.GEOMETRY,
];

const CORREO_REQUIRED_COLUMNS: readonly string[] = [
  SOURCE_COLUMN.CORREO_ID,
  LOCALIDAD_COLUMN.CODLOC_COR,
  LOCALIDAD_COLUMN.FUENTE,
  LOCALIDAD_COLUMN.THE_GEOM,
];

const SIN_MAPEO_REQUIRED_COLUMNS: readonly string[] = [
  LOCALIDAD_COLUMN.ID,
  ...LOCALIDAD_FINAL_WRITTEN_COLUMNS,
  LOCALIDAD_COLUMN.CODIGO_CNV,
  LOCALIDAD_COLUMN.FUENTE_GEOMETRIA,
  LOCALIDAD_COLUMN.GEOMETRY,
];

export const LOCALIDADES_MDM_REQUIRED_COLUMNS_BY_ROLE: Record<LocalidadesMdmTableRole, readonly string[]> = {
  [LOCALIDADES_MDM_TABLE_ROLE.STAGING]: LOCALIDAD_DATA_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: [...LOCALIDAD_FINAL_WRITTEN_COLUMNS, LOCALIDAD_COLUMN.ID],
  [LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO]: SIN_MAPEO_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_OFICIAL]: VIEW_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_NO_OFICIAL]: VIEW_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: UNIDADES_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.CORREO]: CORREO_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_UNIFICADA]: [LOCALIDAD_COLUMN.CODE],
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL]: [LOCALIDAD_COLUMN.CODE],
};

export const LOCALIDADES_DEFAULT_TABLES: Record<LocalidadesMdmTableRole, { schema: string; table: string }> = {
  [LOCALIDADES_MDM_TABLE_ROLE.STAGING]: { schema: "bdj_carto", table: "antel_locality_mdm" },
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: { schema: "carto", table: "locality_mdm" },
  [LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO]: { schema: "bdj_carto", table: "locality_mdm_sin_mapeo" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_OFICIAL]: { schema: "bdj_carto", table: "mv_localidad_mdm_con_geometria_full" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_NO_OFICIAL]: { schema: "bdj_carto", table: "mv_localidad_mdm_con_geometria_no_oficial" },
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: { schema: "carto", table: "mv_territorial_unit_full" },
  [LOCALIDADES_MDM_TABLE_ROLE.CORREO]: { schema: "bdj_carto", table: "correo_localidades_no_oficial" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_UNIFICADA]: { schema: "bdj_carto", table: "mv_locality_mdm_unificada" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL]: { schema: "carto", table: "mv_locality_mdm_full" },
};

export const LOCALIDADES_STAGING_PRIVILEGES: readonly string[] = ["SELECT", "INSERT", "DELETE"];

export const LOCALIDADES_SIN_MAPEO_PRIVILEGES: readonly string[] = ["SELECT", "INSERT", "UPDATE"];

export const LOCALIDADES_REVERT_LABEL = "localidades-mdm";

export const LOCALIDADES_CONFIRM_REQUIRED_MESSAGE =
  "Confirme la carga de localidades MDM: la tabla de staging se reemplaza y la tabla final recibe las altas y los cambios. Sin confirmación solo se permite el análisis.";

export const LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE =
  "Confirme la carga de localidades sin mapeo: la tabla sin mapeo recibe las localidades nuevas y las geometrías que faltan. Sin confirmación solo se permite el análisis.";

export const LOCALIDADES_STEP = {
  VALIDATE: "Validar tablas y columnas",
  PRIVILEGES: "Comprobar privilegios",
  LOCK: "Bloquear la tabla final",
  COMPARE: "Comparar con la tabla final",
  BACKUP: "Escribir los respaldos para revertir",
  STAGING: "Reemplazar la tabla de staging",
  INSERT: "Insertar las localidades nuevas",
  UPDATE: "Actualizar las localidades cambiadas",
  ANALYZE: "Actualizar estadísticas (ANALYZE)",
  COMMIT: "Confirmar cambios",
  LOCK_SIN_MAPEO: "Bloquear la tabla sin mapeo",
  CLASSIFY: "Clasificar con las vistas y las fuentes",
  INSERT_SIN_MAPEO: "Insertar las localidades sin mapeo",
  FILL_INE: "Completar geometría desde unidades territoriales (INE)",
  FILL_CORREO: "Completar geometría desde Correo",
} as const;

export const LOCALIDADES_COMMIT_UNKNOWN_WARNING =
  "No se pudo confirmar el COMMIT: verifique la tabla final de localidades MDM antes de reintentar.";

export const LOCALIDADES_CATALOG_REFRESH_VIEWS: ReadonlyArray<{ schema: string; view: string }> = [
  { schema: "bdj_carto", view: "mv_localidad_mdm_con_geometria_full" },
  { schema: "bdj_carto", view: "mv_localidad_mdm_con_geometria_no_oficial" },
];

export const LOCALIDADES_UNMAPPED_LOCK_ROLES: readonly UnmappedTableRole[] = [
  LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO,
  LOCALIDADES_MDM_TABLE_ROLE.FINAL,
];

export const LOCALIDADES_UNMAPPED_REFRESH_ROLES: readonly UnmappedTableRole[] = [
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_UNIFICADA,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL,
];
