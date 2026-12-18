import type { CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";
import { resolveSchemaName } from "@/core/services/sqlStatements";
import { GENERIC_GEOMETRY_TYPE, GENERIC_SRID } from "../../actualizar-padron/constants";
import { parseGeometryType } from "../../actualizar-padron/domain/geometryType";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { throwIfIssues } from "../../shared/preflightAsserts";
import { labelOf, READ_PRIVILEGES, tableStructureIssuesOf, tablePrivilegeIssues } from "../../shared/targetPreflight";
import { resolveTable, type ResolvedTable, type TableSpec } from "../../shared/tableResolution";
import {
  CANDIDATE_SOURCE,
  LOCALIDAD_COLUMN,
  LOCALIDADES_MDM_TABLE_ROLE,
  LOCALIDADES_SHAPE_UPDATE_PRIVILEGE,
  SHAPE_COLUMNS,
  unmappedRequiredColumnsOf,
  type CandidateSource,
  type UnmappedTableRole,
} from "../constants";
import { ineCandidateSourceOf, type CandidateSourceSpec } from "../domain/candidateSql";
import type { ShapeLayouts } from "../domain/factsSql";
import { labelOfLocalidadesTable } from "../domain/tableRoles";
import type { LocalidadesMdmUnmappedParams } from "../types";

const FINAL_TITLE = "final";
const MULTIPOLYGON_TYPE = "MULTIPOLYGON";
const COLUMN_PRIVILEGE_SQL =
  "SELECT has_column_privilege(current_user, format('%I.%I', $1::text, $2::text), $3::text, $4::text) AS has_privilege";

const RESOLVED_ROLES: readonly UnmappedTableRole[] = [
  LOCALIDADES_MDM_TABLE_ROLE.FINAL,
  LOCALIDADES_MDM_TABLE_ROLE.UNIDADES,
];

export interface UnmappedResolved {
  final: TableLayout;
  geometriaSrid: number;
  units: TableLayout;
  candidates: Record<CandidateSource, CandidateSourceSpec>;
  schemaBlockers: string[];
}

type ResolvedByRole = Partial<Record<UnmappedTableRole, ResolvedTable>>;

/** `candidates` adds the place names and departments the picker reads. */
export interface UnmappedResolveOptions {
  candidates: boolean;
}

const specOf = (params: LocalidadesMdmUnmappedParams, role: UnmappedTableRole, options: UnmappedResolveOptions): TableSpec => ({
  label: labelOfLocalidadesTable(params.tables, role),
  schema: params.tables[role].schema,
  table: params.tables[role].table,
  required: unmappedRequiredColumnsOf(role, options.candidates),
});

async function resolveRoles(
  session: CatalogQuerySession,
  params: LocalidadesMdmUnmappedParams,
  options: UnmappedResolveOptions
): Promise<ResolvedByRole> {
  const resolved: ResolvedByRole = {};
  for (const role of RESOLVED_ROLES) {
    // One pg client: catalog reads are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    resolved[role] = await resolveTable(session, specOf(params, role, options));
  }
  return resolved;
}

function requireRole(resolved: ResolvedByRole, role: UnmappedTableRole): ResolvedTable {
  const entry = resolved[role];
  if (entry === undefined) throw new Error(`Falta la tabla resuelta para el rol ${role}.`);
  return entry;
}

/** The SRID of the geometry comes from its typmod: a generic or missing SRID is a blocker. */
function geometriaSridOf(final: ResolvedTable): { srid: number; issues: string[] } {
  const column = final.layout.columns[LOCALIDAD_COLUMN.GEOMETRY];
  const dataType = final.dataTypes[LOCALIDAD_COLUMN.GEOMETRY];
  if (column === undefined || dataType === undefined) return { srid: GENERIC_SRID, issues: [] };
  const typing = parseGeometryType(dataType);
  if (typing === undefined) {
    return { srid: GENERIC_SRID, issues: [`La columna "${column}" de ${final.label} no es de tipo geometría.`] };
  }
  if (typing.srid === GENERIC_SRID) {
    return {
      srid: GENERIC_SRID,
      issues: [`La columna geométrica "${column}" de ${final.label} no tiene SRID: no se puede determinar el SRID de destino.`],
    };
  }
  const typeName = typing.typeName?.toUpperCase();
  if (typeName !== undefined && typeName !== GENERIC_GEOMETRY_TYPE && typeName !== MULTIPOLYGON_TYPE) {
    return {
      srid: typing.srid,
      issues: [`La columna geométrica "${column}" de ${final.label} es ${typing.typeName}; debe ser MultiPolygon.`],
    };
  }
  return { srid: typing.srid, issues: [] };
}

export async function resolveUnmappedLayouts(
  session: CatalogQuerySession,
  params: LocalidadesMdmUnmappedParams,
  options: UnmappedResolveOptions = { candidates: false }
): Promise<UnmappedResolved> {
  const resolved = await resolveRoles(session, params, options);
  throwIfIssues(Object.values(resolved).flatMap((entry) => entry?.issues ?? []));
  const finalResolved = requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.FINAL);
  const finalTarget = geometriaSridOf(finalResolved);
  const units = requireRole(resolved, LOCALIDADES_MDM_TABLE_ROLE.UNIDADES).layout;
  const schemaBlockers = [
    ...(await tableStructureIssuesOf(session, finalResolved.layout, FINAL_TITLE)),
    ...finalTarget.issues,
  ];
  return {
    final: finalResolved.layout,
    geometriaSrid: finalTarget.srid,
    units,
    candidates: {
      [CANDIDATE_SOURCE.INE]: ineCandidateSourceOf(units),
    },
    schemaBlockers,
  };
}

/** The layouts the classification reads, from a resolved stage. */
export const shapeLayoutsOf = (resolved: UnmappedResolved): ShapeLayouts => ({
  final: resolved.final,
  units: resolved.units,
});

/** UPDATE on each shape column of the final table, checked per column (LG-5, LG-14). */
async function shapeColumnIssues(session: CatalogQuerySession, final: TableLayout): Promise<string[]> {
  const issues: string[] = [];
  for (const logical of SHAPE_COLUMNS) {
    const column = final.columns[logical];
    if (column === undefined) continue;
    // One pg client: privilege checks are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const result = await session.query(COLUMN_PRIVILEGE_SQL, [resolveSchemaName(final.schema), final.table, column, LOCALIDADES_SHAPE_UPDATE_PRIVILEGE]);
    if (!Boolean(result.rows[0]?.has_privilege)) {
      issues.push(`No tiene privilegio ${LOCALIDADES_SHAPE_UPDATE_PRIVILEGE} sobre la columna ${column} de ${labelOf(final)}.`);
    }
  }
  return issues;
}

/** Read privileges on the sources; UPDATE on each shape column of the final table. */
export async function unmappedPrivilegeIssues(session: CatalogQuerySession, resolved: UnmappedResolved): Promise<string[]> {
  const issues: string[] = [];
  for (const layout of [resolved.final, resolved.units]) {
    // One pg client: privilege checks are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    issues.push(...(await tablePrivilegeIssues(session, layout, READ_PRIVILEGES)));
  }
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  issues.push(...(await shapeColumnIssues(session, resolved.final)));
  return issues;
}
