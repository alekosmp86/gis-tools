export const LOCALIDADES_MDM_STAGE = {
  CATALOG: "catalog",
  UNMAPPED: "unmapped",
} as const;

export type LocalidadesMdmStage = (typeof LOCALIDADES_MDM_STAGE)[keyof typeof LOCALIDADES_MDM_STAGE];

export const LOCALIDADES_MDM_TABLE_ROLE = {
  STAGING: "localidades-mdm-staging",
  FINAL: "localidades-mdm-final",
  UNIDADES: "localidades-mdm-unidades",
  VIEW_FULL: "localidades-mdm-view-full",
} as const;

export type LocalidadesMdmTableRole = (typeof LOCALIDADES_MDM_TABLE_ROLE)[keyof typeof LOCALIDADES_MDM_TABLE_ROLE];

export const CATALOG_TABLE_ROLES = [LOCALIDADES_MDM_TABLE_ROLE.STAGING, LOCALIDADES_MDM_TABLE_ROLE.FINAL] as const;

export type CatalogTableRole = (typeof CATALOG_TABLE_ROLES)[number];

export const UNMAPPED_TABLE_ROLES = [
  LOCALIDADES_MDM_TABLE_ROLE.FINAL,
  LOCALIDADES_MDM_TABLE_ROLE.UNIDADES,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL,
] as const;

export type UnmappedTableRole = (typeof UNMAPPED_TABLE_ROLES)[number];

/** Roles of the stage Geometrías before it used one table or the extended final table: a request that carries them is refused. */
export const RETIRED_UNMAPPED_TABLE_ROLES: readonly string[] = [
  "localidades-mdm-geometria",
  "localidades-mdm-correo",
  "localidades-mdm-sin-mapeo",
  "localidades-mdm-view-oficial",
  "localidades-mdm-view-no-oficial",
  "localidades-mdm-view-unificada",
];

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
  DATE_UPDATE_GEOMETRIA: "date_update_geometria",
  ID: "locality_mdm_id",
  OFICIAL: "oficial",
  FUENTE: "fuente",
  CODIGO_FUENTE: "codigo_fuente",
  NOMBRE_FUENTE: "nombre_fuente",
  FUENTE_REF: "fuente_ref",
  ORIGEN: "origen",
  GEOMETRY: "geometry",
  UT_ID: "ut_id",
  UT_ISO_CODE: "ut_iso_code",
  UT_NAME: "ut_name",
  TUT_NAME: "tut_name",
  VMCP_CODE_DPTO: "vmcp_code_dpto",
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

/** LG-1: how a row got its shape. Picker choices (and later shapefile rows) are manual; the rule rows are automatico. */
export const ORIGEN_VALUE = {
  AUTOMATICO: "automatico",
  MANUAL: "manual",
} as const;

/**
 * The shape columns of locality_mdm that stage Geometrías writes and reverts, in the order the SQL sets them. Nothing else of the
 * table is written by this stage.
 */
export const SHAPE_COLUMNS: readonly string[] = [
  LOCALIDAD_COLUMN.OFICIAL,
  LOCALIDAD_COLUMN.FUENTE,
  LOCALIDAD_COLUMN.CODIGO_FUENTE,
  LOCALIDAD_COLUMN.NOMBRE_FUENTE,
  LOCALIDAD_COLUMN.FUENTE_REF,
  LOCALIDAD_COLUMN.GEOMETRY,
  LOCALIDAD_COLUMN.DATE_UPDATE_GEOMETRIA,
  LOCALIDAD_COLUMN.ORIGEN,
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

export const TERRITORIAL_UNIT_CATASTRAL_NAME = "LOCALIDAD CATASTRAL";

/** The fuente of a shape taken from an INE territorial unit. */
export const INE_FUENTE = "INE";

export const UNMAPPED_LIST_KEY = {
  NEW_OFFICIAL: "newOfficial",
  CHANGED_OFFICIAL: "changedOfficial",
  REPLACED: "replaced",
  WITHOUT_SHAPE: "withoutShape",
  FILL_INE: "fillIne",
  NO_SOURCE: "noSource",
} as const;

export type UnmappedListKey = (typeof UNMAPPED_LIST_KEY)[keyof typeof UNMAPPED_LIST_KEY];

export const SOURCE_COLUMN = {
  INE_DEPARTMENT: "vmcp_name_dpto",
} as const;

export const CANDIDATE_SOURCE = {
  INE: "ine",
} as const;

export type CandidateSource = (typeof CANDIDATE_SOURCE)[keyof typeof CANDIDATE_SOURCE];

const CATALOG_STAGING_REQUIRED_COLUMNS: readonly string[] = LOCALIDAD_DATA_COLUMNS;

const CATALOG_FINAL_REQUIRED_COLUMNS: readonly string[] = [...LOCALIDAD_FINAL_WRITTEN_COLUMNS, LOCALIDAD_COLUMN.ID];

export const CATALOG_REQUIRED_COLUMNS_BY_ROLE: Record<CatalogTableRole, readonly string[]> = {
  [LOCALIDADES_MDM_TABLE_ROLE.STAGING]: CATALOG_STAGING_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: CATALOG_FINAL_REQUIRED_COLUMNS,
};

const UNMAPPED_FINAL_REQUIRED_COLUMNS: readonly string[] = [
  LOCALIDAD_COLUMN.CODE,
  LOCALIDAD_COLUMN.NAME,
  LOCALIDAD_COLUMN.ISO_CODE,
  LOCALIDAD_COLUMN.NAME_ALIAS,
  LOCALIDAD_COLUMN.SYSTEM_TLK,
  LOCALIDAD_COLUMN.SYSTEM_CODE_TLK,
  ...SHAPE_COLUMNS,
];

const UNIDADES_REQUIRED_COLUMNS: readonly string[] = [
  LOCALIDAD_COLUMN.UT_ID,
  LOCALIDAD_COLUMN.UT_ISO_CODE,
  LOCALIDAD_COLUMN.UT_NAME,
  LOCALIDAD_COLUMN.TUT_NAME,
  LOCALIDAD_COLUMN.VMCP_CODE_DPTO,
  LOCALIDAD_COLUMN.GEOMETRY,
];

export const UNMAPPED_REQUIRED_COLUMNS_BY_ROLE: Record<UnmappedTableRole, readonly string[]> = {
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: UNMAPPED_FINAL_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: UNIDADES_REQUIRED_COLUMNS,
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL]: [LOCALIDAD_COLUMN.CODE],
};

/** The place names and departments the picker shows, on top of the role's own columns. */
const CANDIDATE_COLUMNS_BY_ROLE: Partial<Record<UnmappedTableRole, readonly string[]>> = {
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: [SOURCE_COLUMN.INE_DEPARTMENT],
};

/** The columns a stage-2 role must have: its own, plus the candidate columns when the picker reads. */
export function unmappedRequiredColumnsOf(role: UnmappedTableRole, candidates: boolean): readonly string[] {
  return candidates
    ? [...new Set([...UNMAPPED_REQUIRED_COLUMNS_BY_ROLE[role], ...(CANDIDATE_COLUMNS_BY_ROLE[role] ?? [])])]
    : UNMAPPED_REQUIRED_COLUMNS_BY_ROLE[role];
}

export const LOCALIDADES_DEFAULT_TABLES: Record<LocalidadesMdmTableRole, { schema: string; table: string }> = {
  [LOCALIDADES_MDM_TABLE_ROLE.STAGING]: { schema: "bdj_carto", table: "antel_locality_mdm" },
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: { schema: "carto", table: "locality_mdm" },
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: { schema: "carto", table: "mv_territorial_unit_full" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL]: { schema: "carto", table: "mv_locality_mdm_full" },
};

export const LOCALIDADES_STAGING_PRIVILEGES: readonly string[] = ["SELECT", "INSERT", "DELETE"];

/** Stage Geometrías writes the shape columns only: UPDATE on each of them, checked per column. */
export const LOCALIDADES_SHAPE_UPDATE_PRIVILEGE = "UPDATE";

export const LOCALIDADES_REVERT_LABEL = "localidades-mdm";

export const LOCALIDADES_CONFIRM_REQUIRED_MESSAGE =
  "Confirme la carga de localidades MDM: la tabla de staging se reemplaza y la tabla final recibe las altas y los cambios. Sin confirmación solo se permite el análisis.";

export const LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE =
  "Confirme la carga de geometrías: la tabla de localidades MDM recibe las formas y sus fuentes. Sin confirmación solo se permite el análisis.";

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
  LOCK_GEOMETRIA: "Bloquear la tabla de localidades MDM",
  CLASSIFY: "Clasificar con la fuente oficial",
  UPDATE_GEOMETRIA: "Escribir las formas de las localidades",
  APPLY_CHOICES: "Aplicar los códigos elegidos",
  FILL_INE: "Completar geometría desde unidades territoriales (INE)",
} as const;

export const LOCALIDADES_COMMIT_UNKNOWN_WARNING =
  "No se pudo confirmar el COMMIT: verifique la tabla final de localidades MDM antes de reintentar.";

export const LOCALIDADES_FINAL_VIEW = { schema: "carto", view: "mv_locality_mdm_full" } as const;

export const LOCALIDADES_UNMAPPED_LOCK_ROLES: readonly UnmappedTableRole[] = [LOCALIDADES_MDM_TABLE_ROLE.FINAL];
