import type { TableLayout } from "../../actualizar-padron/domain/layouts";

/** The physical column names a layout resolved for the given logical names, skipping the ones it did not resolve. */
export const physicalNamesOf = (layout: TableLayout, logicals: readonly string[]): string[] =>
  logicals.flatMap((logical) => {
    const column = layout.columns[logical];
    return column === undefined ? [] : [column];
  });
