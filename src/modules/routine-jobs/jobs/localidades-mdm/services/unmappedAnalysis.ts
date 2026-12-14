import type { CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { textOf } from "../../shared/rowMapping";
import type { RunSession } from "../../cargar-padrones/types";
import {
  buildFinalCodesSql,
  buildSinMapeoRowsSql,
  buildSourceCodesSql,
  buildUnsupportedSridSql,
  buildViewCodesSql,
  type GeometrySource,
} from "../domain/unmappedSql";
import {
  classifyUnmapped,
  duplicateCodesBlockersOf,
  inViewsBlockersOf,
  type UnmappedAnalysis,
  type UnmappedSinMapeoRow,
} from "../domain/unmappedClassify";
import type { LocalidadNameRef } from "../types";
import type { UnmappedResolved } from "./unmappedResolve";

export interface UnmappedSnapshot {
  analysis: UnmappedAnalysis;
  sinMapeoRows: number;
  blockers: string[];
}

type Rows = Record<string, unknown>[];

const rowsOf = async (session: CatalogQuerySession, sql: string, params?: unknown[]): Promise<Rows> =>
  (await session.query(sql, params)).rows as Rows;

const nameRefOf = (row: Record<string, unknown>): LocalidadNameRef => ({
  code: textOf(row.code) ?? "",
  name: textOf(row.name),
});

export async function readSinMapeoRows(session: CatalogQuerySession, sinMapeo: TableLayout): Promise<UnmappedSinMapeoRow[]> {
  const rows = await rowsOf(session, buildSinMapeoRowsSql(sinMapeo));
  return rows.map((row) => ({
    code: textOf(row.code) ?? "",
    name: textOf(row.name),
    localidadCodigoCnv: textOf(row.cnv),
    hasGeometry: row.has_geometry === true,
  }));
}

async function readSourceCodes(session: CatalogQuerySession, source: GeometrySource, cnvs: readonly string[]): Promise<Set<string>> {
  if (cnvs.length === 0) return new Set();
  const rows = await rowsOf(session, buildSourceCodesSql(source), [cnvs]);
  return new Set(rows.map((row) => textOf(row.code) ?? ""));
}

/** A candidate source row with SRID 0 or unknown blocks the run: it cannot be transformed to the target SRID. */
async function sourceSridIssues(
  session: CatalogQuerySession,
  source: GeometrySource,
  cnvs: readonly string[],
  label: string
): Promise<string[]> {
  if (cnvs.length === 0) return [];
  const rows = await rowsOf(session, buildUnsupportedSridSql(source), [cnvs]);
  const unsupported = Number(rows[0]?.unsupported ?? 0);
  if (unsupported === 0) return [];
  return [`La fuente ${label} tiene ${unsupported} geometrías candidatas con SRID 0 o desconocido: no se pueden transformar al SRID de destino.`];
}

const distinctCnvsOf = (rows: readonly UnmappedSinMapeoRow[]): string[] => [
  ...new Set(rows.flatMap((row) => (row.localidadCodigoCnv === null ? [] : [row.localidadCodigoCnv]))),
];

/** LM-14: the read-only classification and its blockers. Every query runs in the caller's transaction. */
export async function readUnmappedSnapshot(session: RunSession, resolved: UnmappedResolved): Promise<UnmappedSnapshot> {
  const finalRows = (await rowsOf(session, buildFinalCodesSql(resolved.final))).map(nameRefOf);
  // One pg client: reads are awaited in turn, so they never overlap.
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const viewRows = await rowsOf(session, buildViewCodesSql(resolved.views));
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const sinMapeoRows = await readSinMapeoRows(session, resolved.sinMapeo);
  const cnvs = distinctCnvsOf(sinMapeoRows);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const ineCodes = await readSourceCodes(session, resolved.ine, cnvs);
  // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
  const correoCodes = await readSourceCodes(session, resolved.correo, cnvs);
  const analysis = classifyUnmapped({
    finalRows,
    viewCodes: new Set(viewRows.map((row) => textOf(row.code) ?? "")),
    sinMapeoRows,
    ineCodes,
    correoCodes,
  });
  const blockers = [
    ...inViewsBlockersOf(analysis.inViews),
    ...duplicateCodesBlockersOf(sinMapeoRows),
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    ...(await sourceSridIssues(session, resolved.ine, cnvs, "INE")),
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    ...(await sourceSridIssues(session, resolved.correo, cnvs, "Correo")),
  ];
  return { analysis, sinMapeoRows: sinMapeoRows.length, blockers };
}
