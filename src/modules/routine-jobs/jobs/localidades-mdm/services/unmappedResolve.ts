import type { CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";
import { GENERIC_GEOMETRY_TYPE, GENERIC_SRID } from "../../actualizar-padron/constants";
import { parseGeometryType } from "../../actualizar-padron/domain/geometryType";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import type { DbColumnMetadata } from "@/core/types/db";
import { throwIfIssues } from "../../shared/preflightAsserts";
import { notNullIssues } from "../../shared/targetIssues";
import {
  labelOf,
  omittedSequenceUsageIssues,
  READ_PRIVILEGES,
  tableStructureIssuesOf,
  tablePrivilegeIssues,
} from "../../shared/targetPreflight";
import { resolveTable, type ResolvedTable, type TableSpec } from "../../shared/tableResolution";
import {
  LOCALIDAD_COLUMN,
  LOCALIDADES_MDM_REQUIRED_COLUMNS_BY_ROLE,
  LOCALIDADES_SIN_MAPEO_PRIVILEGES,
  LOCALIDADES_MDM_TABLE_ROLE,
  type UnmappedTableRole,
} from "../constants";
import { ineGeometrySourceOf, correoGeometrySourceOf, SIN_MAPEO_WRITTEN, type GeometrySource } from "../domain/unmappedSql";
import { labelOfLocalidadesTable } from "../domain/tableRoles";
import { physicalNamesOf } from "../domain/physicalColumns";
import type { LocalidadesMdmUnmappedParams } from "../types";

const SIN_MAPEO_TITLE = "de sin mapeo";
const MULTIPOLYGON_TYPE = "MULTIPOLYGON";

const RESOLVED_ROLES: readonly UnmappedTableRole[] = [
  LOCALIDADES_MDM_TABLE_ROLE.FINAL,
  LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_OFICIAL,
  LOCALIDADES_MDM_TABLE_ROLE.VIEW_NO_OFICIAL,
  LOCALIDADES_MDM_TABLE_ROLE.UNIDADES,
  LOCALIDADES_MDM_TABLE_ROLE.CORREO,
];

export interface UnmappedResolved {
  final: TableLayout;
  sinMapeo: TableLayout;
  sinMapeoCatalog: DbColumnMetadata[];
  sinMapeoWritten: string[];
  sinMapeoSrid: number;
  views: TableLayout[];
  ine: GeometrySource;
  correo: GeometrySource;
  schemaBlockers: string[];
}

type ResolvedByRole = Partial<Record<UnmappedTableRole, ResolvedTable>>;

const specOf = (params: LocalidadesMdmUnmappedParams, role: UnmappedTableRole): TableSpec => ({
  label: labelOfLocalidadesTable(params.tables, role),
  schema: params.tables[role].schema,
  table: params.tables[role].table,
  required: LOCALIDADES_MDM_REQUIRED_COLUMNS_BY_ROLE[role],
});

async function resolveRoles(session: CatalogQuerySession, params: LocalidadesMdmUnmappedParams): Promise<ResolvedByRole> {
  const resolved: ResolvedByRole = {};
  for (const role of RESOLVED_ROLES) {
    // One pg client: catalog reads are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    resolved[role] = await resolveTable(session, specOf(params, role));
  }
  return resolved;
}

function requireRole(resolved: ResolvedByRole, role: UnmappedTableRole): ResolvedTable {
  const entry = resolved[role];
  if (entry === undefined) throw new Error(`Falta la tabla resuelta para el rol ${role}.`);
  return entry;
}

/** The SRID of sin mapeo's geometry comes from its typmod: a generic or missing SRID is a blocker. */
function sinMapeoSridOf(sinMapeo: ResolvedTable): { srid: number; issues: string[] } {
  const column = sinMapeo.layout.columns[LOCALIDAD_COLUMN.GEOMETRY];
  const dataType = sinMapeo.dataTypes[LOCALIDAD_COLUMN.GEOMETRY];
  if (column === undefined || dataType === undefined) return { srid: GENERIC_SRID, issues: [] };
  const typing = parseGeometryType(dataType);
  if (typing === undefined) {
    return { srid: GENERIC_SRID, issues: [`La columna "${column}" de ${sinMapeo.label} no es de tipo geometría.`] };
  }
  if (typing.srid === GENERIC_SRID) {
    return {
      srid: GENERIC_SRID,
      issues: [`La columna geométrica "${column}" de ${sinMapeo.label} no tiene SRID: no se puede determinar el SRID de destino.`],
    };
  }
  const typeName = typing.typeName?.toUpperCase();
  if (typeName !== undefined && typeName !== GENERIC_GEOMETRY_TYPE && typeName !== MULTIPOLYGON_TYPE) {
    return {
      srid: typing.srid,
      issues: [`La columna geométrica "${column}" de ${sinMapeo.label} es ${typing.typeName}; debe ser MultiPolygon.`],
    };
  }
  return { srid: typing.srid, issues: [] };
}

export async function resolveUnmappedLayouts(
  session: CatalogQuerySession,
  params: LocalidadesMdmUnmappedParams
): Promise<UnmappedResolved> {
  const resolved = await resolveRoles(session, params);
  throwIfIssues(Object.values(resolved).flatMap((entry) => entry?.issues ?? []));
  const sinMapeo = requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO);
  const sinMapeoTarget = sinMapeoSridOf(sinMapeo);
  const writtenColumns = physicalNamesOf(sinMapeo.layout, SIN_MAPEO_WRITTEN);
  const schemaBlockers = [
    ...(await tableStructureIssuesOf(session, sinMapeo.layout, SIN_MAPEO_TITLE)),
    ...notNullIssues(labelOf(sinMapeo.layout), sinMapeo.catalog, [], writtenColumns),
    ...sinMapeoTarget.issues,
  ];
  const unidades = requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.UNIDADES).layout;
  const correo = requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.CORREO).layout;
  return {
    final: requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.FINAL).layout,
    sinMapeo: sinMapeo.layout,
    sinMapeoCatalog: sinMapeo.catalog,
    sinMapeoWritten: physicalNamesOf(sinMapeo.layout, SIN_MAPEO_WRITTEN),
    sinMapeoSrid: sinMapeoTarget.srid,
    views: [
      requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.VIEW_OFICIAL).layout,
      requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.VIEW_NO_OFICIAL).layout,
    ],
    ine: ineGeometrySourceOf(unidades),
    correo: correoGeometrySourceOf(correo),
    schemaBlockers,
  };
}

const sourceLayoutsOf = (resolved: UnmappedResolved): TableLayout[] => [
  resolved.final,
  ...resolved.views,
  resolved.ine.layout,
  resolved.correo.layout,
];

/** Read privileges on every source, and the write privileges on sin mapeo. */
export async function unmappedPrivilegeIssues(session: CatalogQuerySession, resolved: UnmappedResolved): Promise<string[]> {
  const issues: string[] = [];
  for (const layout of sourceLayoutsOf(resolved)) {
    // One pg client: privilege checks are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    issues.push(...(await tablePrivilegeIssues(session, layout, READ_PRIVILEGES)));
  }
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  issues.push(...(await tablePrivilegeIssues(session, resolved.sinMapeo, LOCALIDADES_SIN_MAPEO_PRIVILEGES)));
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  issues.push(
    ...(await omittedSequenceUsageIssues(session, resolved.sinMapeo, resolved.sinMapeoCatalog, resolved.sinMapeoWritten))
  );
  return issues;
}
