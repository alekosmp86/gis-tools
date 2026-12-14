import { createStepTimer, type StepTimer } from "../../cargar-padrones/services/runSteps";
import type { RunDeps, RunProgress, RunSession } from "../../cargar-padrones/types";
import { DETAIL_LIST_LIMIT } from "../../shared/limits";
import { assertConfirmedOrDryRun, throwIfIssues } from "../../shared/preflightAsserts";
import { withRunSession } from "../../shared/transaction";
import {
  CATALOG_TABLE_ROLES,
  LOCALIDADES_COMMIT_UNKNOWN_WARNING,
  LOCALIDADES_CONFIRM_REQUIRED_MESSAGE,
  LOCALIDADES_MDM_STAGE,
  LOCALIDADES_STEP,
} from "../constants";
import { renamedOf } from "../domain/classify";
import { buildLocalidadRecords, normalizeCatalogRows, normalizeMappingRows } from "../domain/normalize";
import { plannedLocalidadesMdmStepLabels } from "../domain/plannedSteps";
import { catalogBlockersOf, fileWarningsOf, lengthBlockersOf, mappingBlockersOf } from "../domain/validation";
import { assertDistinctLocalidadesTables, catalogRefreshStatements, labelsOfLocalidadesTables } from "../domain/tableRoles";
import type {
  CatalogEntry,
  LocalidadChange,
  LocalidadRecord,
  LocalidadesMdmCounts,
  LocalidadesMdmCatalogParams,
  LocalidadesMdmCatalogResult,
  MappingEntry,
} from "../types";
import { localidadesPrivilegeIssues } from "./preflight";
import { resolveLocalidadesLayouts, type LocalidadesResolved } from "./resolveLayouts";
import { runLocalidadesTransaction, type LocalidadesOutcome } from "./localidadesSteps";

interface PreparedFiles {
  catalog: CatalogEntry[];
  mapping: MappingEntry[];
  records: LocalidadRecord[];
  blockers: string[];
  warnings: string[];
}

interface Checks {
  blockers: string[];
  privilegeInfo: string[];
}

const capped = <Item>(items: readonly Item[]): Item[] => items.slice(0, DETAIL_LIST_LIMIT);

function prepareFiles(params: LocalidadesMdmCatalogParams): PreparedFiles {
  const catalog = normalizeCatalogRows(params.catalog.rows);
  const mapping = normalizeMappingRows(params.mapping.rows);
  const catalogCodes = new Set(catalog.flatMap((entry) => (entry.code === null ? [] : [entry.code])));
  return {
    catalog,
    mapping,
    records: buildLocalidadRecords(catalog, mapping),
    blockers: [...catalogBlockersOf(catalog), ...mappingBlockersOf(mapping, catalogCodes)],
    warnings: fileWarningsOf(catalog, mapping),
  };
}

async function checksOf(
  session: RunSession,
  params: LocalidadesMdmCatalogParams,
  resolved: LocalidadesResolved,
  files: PreparedFiles,
  timer: StepTimer
): Promise<Checks> {
  const privilegeIssues = await timer.run(LOCALIDADES_STEP.PRIVILEGES, () => localidadesPrivilegeIssues(session, resolved));
  const blockers = [...files.blockers, ...resolved.schemaBlockers, ...lengthBlockersOf(files.records, resolved.limits)];
  if (!params.dryRun) throwIfIssues([...blockers, ...privilegeIssues]);
  return { blockers, privilegeInfo: params.dryRun ? privilegeIssues : [] };
}

function countsOf(files: PreparedFiles, outcome: LocalidadesOutcome, renamed: LocalidadChange[]): LocalidadesMdmCounts {
  return {
    catalogRows: files.catalog.length,
    mappingRows: files.mapping.length,
    codes: files.records.length,
    unchanged: outcome.analysis.unchanged,
    new: outcome.analysis.newCodes.length,
    changed: outcome.analysis.changed.length,
    renamed: renamed.length,
    absent: outcome.analysis.absent.length,
    stagingRowsBefore: outcome.stagingRowsBefore,
    stagingInserted: outcome.stagingInserted,
    inserted: outcome.inserted,
    updated: outcome.updated,
  };
}

function buildResult(
  params: LocalidadesMdmCatalogParams,
  files: PreparedFiles,
  checks: Checks,
  outcome: LocalidadesOutcome,
  stepTimings: LocalidadesMdmCatalogResult["stepTimings"]
): LocalidadesMdmCatalogResult {
  const renamed = renamedOf(outcome.analysis.changed);
  return {
    stage: LOCALIDADES_MDM_STAGE.CATALOG,
    dryRun: params.dryRun,
    targetModified: outcome.targetModified,
    outcomeUnknown: outcome.outcomeUnknown,
    files: { catalog: params.catalog.fileName, mapping: params.mapping.fileName },
    counts: countsOf(files, outcome, renamed),
    newCodes: capped(outcome.analysis.newCodes),
    changed: capped(outcome.analysis.changed),
    renamed: capped(renamed),
    absent: capped(outcome.analysis.absent),
    blockers: params.dryRun ? checks.blockers : [],
    warnings: [...files.warnings, ...(outcome.commitError === undefined ? [] : [LOCALIDADES_COMMIT_UNKNOWN_WARNING])],
    privilegeInfo: checks.privilegeInfo,
    ...(outcome.stagingBackup === undefined ? {} : { stagingBackup: outcome.stagingBackup }),
    ...(outcome.finalBackup === undefined ? {} : { finalBackup: outcome.finalBackup }),
    refreshStatements: outcome.targetModified ? catalogRefreshStatements() : [],
    tables: labelsOfLocalidadesTables(params.tables, CATALOG_TABLE_ROLES),
    stepTimings,
  };
}

async function runOnSession(
  session: RunSession,
  params: LocalidadesMdmCatalogParams,
  files: PreparedFiles,
  deps: RunDeps,
  onProgress?: (progress: RunProgress) => void
): Promise<LocalidadesMdmCatalogResult> {
  const timer = createStepTimer({
    now: deps.now,
    total: plannedLocalidadesMdmStepLabels(params).length,
    onProgress,
  });
  const resolved = await timer.run(LOCALIDADES_STEP.VALIDATE, () => resolveLocalidadesLayouts(session, params));
  const checks = await checksOf(session, params, resolved, files, timer);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const outcome = await runLocalidadesTransaction(session, { params, resolved, records: files.records, timer });
  return buildResult(params, files, checks, outcome, timer.timings);
}

export async function runCatalogLocalidadesMdm(
  params: LocalidadesMdmCatalogParams,
  deps: RunDeps,
  onProgress?: (progress: RunProgress) => void
): Promise<LocalidadesMdmCatalogResult> {
  assertConfirmedOrDryRun(params, LOCALIDADES_CONFIRM_REQUIRED_MESSAGE);
  assertDistinctLocalidadesTables(params);
  const files = prepareFiles(params);
  if (!params.dryRun) throwIfIssues(files.blockers);
  return withRunSession(params.config, deps, (session) => runOnSession(session, params, files, deps, onProgress));
}
