import { buildQualifiedTableLabel, resolveSchemaName } from "@/core/services/sqlStatements";
import { buildRefreshMaterializedViewStatement } from "../../shared/refreshSuggestion";
import { LOCALIDADES_FINAL_VIEW, LOCALIDADES_MDM_TABLE_ROLE, type LocalidadesMdmTableRole } from "../constants";
import type { LocalidadesMdmTableRef, UnmappedTables } from "../types";

export function labelOfLocalidadesTable<Role extends string>(
  tables: Record<Role, LocalidadesMdmTableRef>,
  role: Role
): string {
  return buildQualifiedTableLabel(tables[role].schema, tables[role].table);
}

export function labelsOfLocalidadesTables<Role extends string>(
  tables: Record<Role, LocalidadesMdmTableRef>,
  roles: readonly Role[]
): Record<Role, string> {
  return Object.fromEntries(roles.map((role) => [role, labelOfLocalidadesTable(tables, role)])) as Record<Role, string>;
}

export function assertDistinctLocalidadesTables(params: {
  tables: Partial<Record<LocalidadesMdmTableRole, LocalidadesMdmTableRef>>;
}): void {
  const names = Object.values(params.tables).map((ref) => `${resolveSchemaName(ref.schema)}.${ref.table}`);
  if (new Set(names).size !== names.length) {
    throw new Error("Cada rol de tabla de localidades MDM debe apuntar a una tabla distinta. Elija tablas distintas.");
  }
}

export const catalogRefreshStatements = (): string[] => [
  buildRefreshMaterializedViewStatement(LOCALIDADES_FINAL_VIEW.schema, LOCALIDADES_FINAL_VIEW.view),
];

export const unmappedRefreshStatements = (tables: UnmappedTables): string[] => [
  buildRefreshMaterializedViewStatement(
    tables[LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL].schema,
    tables[LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL].table
  ),
];
