import type { CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";
import { omittedSequenceUsageIssues, tablePrivilegeIssues, writeTargetPrivilegeIssues } from "../../shared/targetPreflight";
import { LOCALIDAD_DATA_COLUMNS, LOCALIDADES_STAGING_PRIVILEGES } from "../constants";
import { physicalNamesOf } from "../domain/physicalColumns";
import type { LocalidadesResolved } from "./resolveLayouts";

export async function localidadesPrivilegeIssues(
  session: CatalogQuerySession,
  resolved: LocalidadesResolved
): Promise<string[]> {
  // One pg client: privilege checks are awaited in turn, so they never overlap.
  // react-doctor-disable-next-line react-doctor/async-parallel, react-doctor/server-sequential-independent-await
  const stagingIssues = await tablePrivilegeIssues(session, resolved.staging.layout, LOCALIDADES_STAGING_PRIVILEGES);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const stagingSequenceIssues = await omittedSequenceUsageIssues(
    session,
    resolved.staging.layout,
    resolved.staging.catalog,
    physicalNamesOf(resolved.staging.layout, LOCALIDAD_DATA_COLUMNS)
  );
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const finalIssues = await writeTargetPrivilegeIssues(session, resolved.final, false);
  return [...stagingIssues, ...stagingSequenceIssues, ...finalIssues];
}
