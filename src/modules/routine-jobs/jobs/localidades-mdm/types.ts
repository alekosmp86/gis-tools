import type { DbConfig } from "@/core/types/db";
import type { StepTiming } from "../cargar-padrones/types";
import type { TableRevertBackup } from "../shared/revertBackup";
import type { ShapeFeatureRef, ShapeMatch } from "./domain/shapeMatch";
import type {
  CandidateSource,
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

export interface LocalidadChoice {
  code: string;
  source: CandidateSource;
  id: string;
}

export interface ShapeUpload {
  fileName: string;
  srid: number;
  label: string;
  /** A code attribute was chosen: name matches must share the department prefix. */
  codeAttribute: boolean;
  /** A prefix attribute was chosen: name matches must share its two-letter department. */
  prefixAttribute: boolean;
  features: ShapeFeatureRef[];
  accepted: number[];
}

export interface LocalidadesMdmUnmappedParams {
  config: DbConfig;
  stage: typeof LOCALIDADES_MDM_STAGE.UNMAPPED;
  tables: UnmappedTables;
  choices: LocalidadChoice[];
  shapes: ShapeUpload | null;
  dryRun: boolean;
  confirm: boolean;
}

export interface LocalidadCandidate {
  source: CandidateSource;
  id: string;
  code: string;
  name: string | null;
  department: string | null;
}

export interface AppliedLocalidadChoice {
  code: string;
  localityName: string | null;
  chosenCode: string;
  chosenName: string | null;
  source: CandidateSource;
}

export interface LocalidadesCandidatesParams {
  config: DbConfig;
  tables: UnmappedTables;
}

/** The picker's places and the rows of LM-25 that need a code. */
export interface LocalidadCandidatesReply {
  candidates: LocalidadCandidate[];
  eligible: LocalidadNameRef[];
}

export interface LocalidadesCandidateGeometryParams extends LocalidadesCandidatesParams {
  source: CandidateSource;
  id: string;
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

/** A locality of the Geometrías stage with its source detail (the previous source for a replaced row). */
export interface GeometriaListRef extends LocalidadNameRef {
  detail: string | null;
}

export interface LocalidadesUnmappedCounts {
  finalRows: number;
  shapeFill: number;
  shapeUpdate: number;
  shapeOfficial: number;
  shapeUnmatched: number;
  shapeWritten: number;
  newOfficial: number;
  changedOfficial: number;
  replaced: number;
  withoutShape: number;
  fillIne: number;
  noSource: number;
  updated: number;
  filledIne: number;
  choicesApplied: number;
  rowsWithoutShape: number;
}

export type LocalidadesUnmappedLists = Record<UnmappedListKey, GeometriaListRef[]>;

export interface LocalidadesMdmUnmappedResult {
  stage: typeof LOCALIDADES_MDM_STAGE.UNMAPPED;
  dryRun: boolean;
  targetModified: boolean;
  outcomeUnknown: boolean;
  counts: LocalidadesUnmappedCounts;
  lists: LocalidadesUnmappedLists;
  eligible: LocalidadNameRef[];
  shapeMatches: ShapeMatch[];
  choicesApplied: AppliedLocalidadChoice[];
  blockers: string[];
  privilegeInfo: string[];
  revertBackup?: TableRevertBackup;
  refreshStatements: string[];
  tables: Record<UnmappedTableRole, string>;
  stepTimings: StepTiming[];
}

export type LocalidadesMdmResult = LocalidadesMdmCatalogResult | LocalidadesMdmUnmappedResult;
