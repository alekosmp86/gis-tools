import type { CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";
import type { DbColumnMetadata } from "@/core/types/db";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { throwIfIssues } from "../../shared/preflightAsserts";
import { physicalNamesOf } from "../domain/physicalColumns";
import { notNullIssues } from "../../shared/targetIssues";
import { labelOf, tableStructureIssuesOf, targetStructureIssuesOf } from "../../shared/targetPreflight";
import {
  resolveTable,
  resolveWritableTarget,
  type ResolvedTable,
  type TableSpec,
  type WritableTargetLayout,
} from "../../shared/tableResolution";
import {
  LOCALIDAD_COLUMN,
  LOCALIDAD_DATA_COLUMNS,
  LOCALIDAD_FINAL_WRITTEN_COLUMNS,
  LOCALIDADES_MDM_REQUIRED_COLUMNS_BY_ROLE,
  LOCALIDADES_MDM_TABLE_ROLE,
} from "../constants";
import { limitsOf, tightestLimits } from "../domain/columnLimits";
import { labelOfLocalidadesTable } from "../domain/tableRoles";
import type { ColumnLimits, LocalidadesMdmCatalogParams } from "../types";

const STAGING_TITLE = "de staging";
const FINAL_TITLE = "final";

export interface LocalidadesResolved {
  staging: { layout: TableLayout; catalog: DbColumnMetadata[] };
  final: WritableTargetLayout;
  limits: ColumnLimits;
  schemaBlockers: string[];
}

const specOf = (params: LocalidadesMdmCatalogParams, role: typeof LOCALIDADES_MDM_TABLE_ROLE.STAGING | typeof LOCALIDADES_MDM_TABLE_ROLE.FINAL): TableSpec => ({
  label: labelOfLocalidadesTable(params.tables, role),
  schema: params.tables[role].schema,
  table: params.tables[role].table,
  required: LOCALIDADES_MDM_REQUIRED_COLUMNS_BY_ROLE[role],
});


async function stagingStructureIssues(session: CatalogQuerySession, staging: ResolvedTable): Promise<string[]> {
  const written = physicalNamesOf(staging.layout, LOCALIDAD_DATA_COLUMNS);
  return [
    ...(await tableStructureIssuesOf(session, staging.layout, STAGING_TITLE)),
    ...notNullIssues(labelOf(staging.layout), staging.catalog, [], written),
  ];
}

export async function resolveLocalidadesLayouts(
  session: CatalogQuerySession,
  params: LocalidadesMdmCatalogParams
): Promise<LocalidadesResolved> {
  // One pg client: catalog reads are awaited in turn, so they never overlap.
  // react-doctor-disable-next-line react-doctor/async-parallel, react-doctor/server-sequential-independent-await
  const staging = await resolveTable(session, specOf(params, LOCALIDADES_MDM_TABLE_ROLE.STAGING));
  // react-doctor-disable-next-line react-doctor/async-parallel, react-doctor/server-sequential-independent-await
  const finalResolved = await resolveWritableTarget(session, {
    ...specOf(params, LOCALIDADES_MDM_TABLE_ROLE.FINAL),
    idLogical: LOCALIDAD_COLUMN.ID,
  });
  throwIfIssues([...staging.issues, ...finalResolved.issues]);
  const schemaBlockers = [
    ...(await stagingStructureIssues(session, staging)),
    ...(await targetStructureIssuesOf(session, finalResolved.target, LOCALIDAD_FINAL_WRITTEN_COLUMNS, FINAL_TITLE)),
  ];
  return {
    staging: { layout: staging.layout, catalog: staging.catalog },
    final: finalResolved.target,
    limits: tightestLimits(
      limitsOf(staging.layout, staging.catalog),
      limitsOf(finalResolved.target, finalResolved.target.catalog)
    ),
    schemaBlockers,
  };
}
