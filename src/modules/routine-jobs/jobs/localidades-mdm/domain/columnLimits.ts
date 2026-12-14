import type { DbColumnMetadata } from "@/core/types/db";
import type { TableLayout } from "../../actualizar-padron/domain/layouts";
import { LOCALIDAD_DATA_COLUMNS, type LocalidadDataColumn } from "../constants";
import type { ColumnLimits } from "../types";

const LENGTH_PATTERN = /\((\d+)\)/;

const limitOfDataType = (dataType: string): number | undefined => {
  const match = LENGTH_PATTERN.exec(dataType);
  return match ? Number(match[1]) : undefined;
};

const dataTypeOf = (catalog: readonly DbColumnMetadata[], column: string | undefined): string | undefined =>
  column === undefined ? undefined : catalog.find((entry) => entry.column_name === column)?.data_type;

/** The text length each logical column takes in one table, read from the column type as the database reports it. */
export function limitsOf(layout: TableLayout, catalog: readonly DbColumnMetadata[]): ColumnLimits {
  const entries = LOCALIDAD_DATA_COLUMNS.flatMap((column: LocalidadDataColumn) => {
    const dataType = dataTypeOf(catalog, layout.columns[column]);
    const limit = dataType === undefined ? undefined : limitOfDataType(dataType);
    return limit === undefined ? [] : [[column, limit] as const];
  });
  return Object.fromEntries(entries);
}

/** A value must fit every table it is written to, so each column keeps the tightest limit. */
export function tightestLimits(...limitSets: ColumnLimits[]): ColumnLimits {
  const merged: ColumnLimits = {};
  for (const limits of limitSets) {
    for (const column of LOCALIDAD_DATA_COLUMNS) {
      const limit = limits[column];
      const current = merged[column];
      if (limit !== undefined && (current === undefined || limit < current)) merged[column] = limit;
    }
  }
  return merged;
}
