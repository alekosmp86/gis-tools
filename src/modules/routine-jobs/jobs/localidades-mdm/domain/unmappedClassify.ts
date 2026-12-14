import { SAMPLE_LIMIT } from "../../shared/limits";
import { plural } from "../../shared/text";
import type { LocalidadNameRef } from "../types";

export interface UnmappedSinMapeoRow {
  code: string;
  name: string | null;
  localidadCodigoCnv: string | null;
  hasGeometry: boolean;
}

interface UnmappedClassifyInput {
  finalRows: readonly LocalidadNameRef[];
  viewCodes: ReadonlySet<string>;
  sinMapeoRows: readonly UnmappedSinMapeoRow[];
  ineCodes: ReadonlySet<string>;
  correoCodes: ReadonlySet<string>;
}

export interface UnmappedAnalysis {
  newUnmapped: LocalidadNameRef[];
  inViews: LocalidadNameRef[];
  notInFinal: LocalidadNameRef[];
  geometryIne: LocalidadNameRef[];
  geometryCorreo: LocalidadNameRef[];
  geometryNone: LocalidadNameRef[];
  withoutCode: LocalidadNameRef[];
}

const refOf = (row: { code: string; name: string | null }): LocalidadNameRef => ({ code: row.code, name: row.name });

const codesOf = (rows: readonly { code: string }[]): Set<string> => new Set(rows.map((row) => row.code));

/** The rows that still need a geometry and have a localidad_codigo_cnv to look it up with. */
const needingGeometry = (rows: readonly UnmappedSinMapeoRow[]): UnmappedSinMapeoRow[] =>
  rows.filter((row) => !row.hasGeometry && row.localidadCodigoCnv !== null);

/** Rows still without geometry and without localidad_codigo_cnv: someone has to choose the code. */
export function withoutCodeOf(rows: readonly UnmappedSinMapeoRow[]): LocalidadNameRef[] {
  return rows.filter((row) => !row.hasGeometry && row.localidadCodigoCnv === null).map(refOf);
}

/** LM-14: classifies the final and sin mapeo tables against the two views and the geometry sources. Read-only. */
export function classifyUnmapped(input: UnmappedClassifyInput): UnmappedAnalysis {
  const sinMapeoCodes = codesOf(input.sinMapeoRows);
  const finalCodes = codesOf(input.finalRows);
  const needing = needingGeometry(input.sinMapeoRows);
  const fromIne = needing.filter((row) => input.ineCodes.has(row.localidadCodigoCnv ?? ""));
  const fromIneRows = new Set(fromIne);
  const notFromIne = needing.filter((row) => !fromIneRows.has(row));
  const fromCorreo = notFromIne.filter((row) => input.correoCodes.has(row.localidadCodigoCnv ?? ""));
  const fromCorreoRows = new Set(fromCorreo);
  return {
    newUnmapped: input.finalRows
      .filter((row) => !input.viewCodes.has(row.code) && !sinMapeoCodes.has(row.code))
      .map(refOf),
    inViews: input.sinMapeoRows.filter((row) => input.viewCodes.has(row.code)).map(refOf),
    notInFinal: input.sinMapeoRows.filter((row) => !finalCodes.has(row.code)).map(refOf),
    geometryIne: fromIne.map(refOf),
    geometryCorreo: fromCorreo.map(refOf),
    geometryNone: notFromIne.filter((row) => !fromCorreoRows.has(row)).map(refOf),
    withoutCode: withoutCodeOf(input.sinMapeoRows),
  };
}

const listedCodesOf = (codes: readonly string[]): string => {
  const shown = codes.slice(0, SAMPLE_LIMIT).join(", ");
  return codes.length > SAMPLE_LIMIT ? `${shown} y ${codes.length - SAMPLE_LIMIT} más` : shown;
};

/** LM-14(b): a sin mapeo code now in a view would duplicate in mv_locality_mdm_unificada and break its refresh. */
export function inViewsBlockersOf(inViews: readonly LocalidadNameRef[]): string[] {
  if (inViews.length === 0) return [];
  const codes = inViews.map((row) => row.code);
  return [
    `${plural(codes.length, "localidad de sin mapeo ya tiene", "localidades de sin mapeo ya tienen")} código en una vista de geometría: ${listedCodesOf(codes)}. Quítelas a mano de la tabla sin mapeo: el proceso no borra filas.`,
  ];
}

/** LM-14(h): a code repeated in sin mapeo would make the classification and the code-keyed revert ambiguous. */
export function duplicateCodesBlockersOf(rows: readonly UnmappedSinMapeoRow[]): string[] {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.code, (counts.get(row.code) ?? 0) + 1);
  const repeated = [...counts].filter(([, count]) => count > 1).map(([code]) => code);
  if (repeated.length === 0) return [];
  return [
    `${plural(repeated.length, "código aparece", "códigos aparecen")} más de una vez en la tabla sin mapeo: ${listedCodesOf(repeated)}. Quítelos a mano: el proceso no borra filas.`,
  ];
}
