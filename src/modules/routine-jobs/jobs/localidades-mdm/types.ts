import type { DbConfig } from "@/core/types/db";
import type { StepTiming } from "../cargar-padrones/types";
import type { TableRevertBackup } from "../shared/revertBackup";
import type {
  CatalogTableRole,
  LocalidadDataColumn,
  LOCALIDADES_MDM_STAGE,
  UnmappedListKey,
  UnmappedTableRole,
} from "./constants";

export type RawCell = string | number | null;

export type RawRow = Record<string, RawCell>;

export interface SourceFile {
  fileName: string;
  rows: RawRow[];
}

export interface CatalogEntry {
  line: number;
  code: string | null;
  name: string | null;
  isoCode: string | null;
}

export interface MappingEntry {
  line: number;
  code: string | null;
  system: string | null;
  systemCode: string | null;
}

export type LocalidadRecord = Record<LocalidadDataColumn, string | null>;

export type ColumnLimits = Partial<Record<LocalidadDataColumn, number>>;

export interface LocalidadesMdmTableRef {
  schema: string;
  table: string;
}

export type CatalogTables = Record<CatalogTableRole, LocalidadesMdmTableRef>;

export type UnmappedTables = Record<UnmappedTableRole, LocalidadesMdmTableRef>;

export interface LocalidadesMdmCatalogParams {
  config: DbConfig;
  stage: typeof LOCALIDADES_MDM_STAGE.CATALOG;
  tables: CatalogTables;
  catalog: SourceFile;
  mapping: SourceFile;
  dryRun: boolean;
  confirm: boolean;
}

export interface LocalidadesMdmUnmappedParams {
  config: DbConfig;
  stage: typeof LOCALIDADES_MDM_STAGE.UNMAPPED;
  tables: UnmappedTables;
  dryRun: boolean;
  confirm: boolean;
}

export type LocalidadesMdmParams = LocalidadesMdmCatalogParams | LocalidadesMdmUnmappedParams;

export interface LocalidadNameRef {
  code: string;
  name: string | null;
}

export interface LocalidadChange {
  code: string;
  name: string | null;
  previousName: string | null;
  columns: LocalidadDataColumn[];
}

export interface LocalidadAnalysis {
  unchanged: number;
  newCodes: LocalidadNameRef[];
  changed: LocalidadChange[];
  absent: LocalidadNameRef[];
}

export interface LocalidadesMdmCounts {
  catalogRows: number;
  mappingRows: number;
  codes: number;
  unchanged: number;
  new: number;
  changed: number;
  renamed: number;
  absent: number;
  stagingRowsBefore: number;
  stagingInserted: number;
  inserted: number;
  updated: number;
}

export interface LocalidadesFileNames {
  catalog: string;
  mapping: string;
}

export interface LocalidadesMdmCatalogResult {
  stage: typeof LOCALIDADES_MDM_STAGE.CATALOG;
  dryRun: boolean;
  targetModified: boolean;
  outcomeUnknown: boolean;
  files: LocalidadesFileNames;
  counts: LocalidadesMdmCounts;
  newCodes: LocalidadNameRef[];
  changed: LocalidadChange[];
  renamed: LocalidadChange[];
  absent: LocalidadNameRef[];
  blockers: string[];
  warnings: string[];
  privilegeInfo: string[];
  stagingBackup?: TableRevertBackup;
  finalBackup?: TableRevertBackup;
  refreshStatements: string[];
  tables: Record<CatalogTableRole, string>;
  stepTimings: StepTiming[];
}

export interface LocalidadesUnmappedCounts {
  sinMapeoRows: number;
  newUnmapped: number;
  inViews: number;
  notInFinal: number;
  geometryIne: number;
  geometryCorreo: number;
  geometryNone: number;
  withoutCode: number;
  inserted: number;
  filledIne: number;
  filledCorreo: number;
}

export type LocalidadesUnmappedLists = Record<UnmappedListKey, LocalidadNameRef[]>;

export interface LocalidadesMdmUnmappedResult {
  stage: typeof LOCALIDADES_MDM_STAGE.UNMAPPED;
  dryRun: boolean;
  targetModified: boolean;
  outcomeUnknown: boolean;
  counts: LocalidadesUnmappedCounts;
  lists: LocalidadesUnmappedLists;
  blockers: string[];
  privilegeInfo: string[];
  revertBackup?: TableRevertBackup;
  refreshStatements: string[];
  tables: Record<UnmappedTableRole, string>;
  stepTimings: StepTiming[];
}

export type LocalidadesMdmResult = LocalidadesMdmCatalogResult | LocalidadesMdmUnmappedResult;
