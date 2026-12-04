import { useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { DbConfig } from "@/core/types/db";
import type { CatalogTable, TableListing } from "@/core/types/tableCatalog";
import type { SearchableSelectNotice, SearchableSelectOption } from "@/ui-kit/components/SearchableSelect";
import { labelOf, schemaMissingMessage } from "@/ui-kit/components/tableSelectorLogic";
import { AlertType } from "@/ui-kit/types/ui";
import {
  connectionValuesOf,
  missingConnectionFieldsOf,
  useDbSchemasQuery,
  useDbTablesQuery,
  type DbConnectionValues,
} from "./useDbCatalogQueries";

interface DbCatalogPicker {
  options: SearchableSelectOption[];
  notice?: SearchableSelectNotice;
  disabledHint: string | null;
  onOpenChange: (isOpen: boolean) => void;
}

const LOADING_MESSAGE = "Cargando...";
const LOAD_FAILED_MESSAGE = "No se pudo consultar la base de datos.";
const SCHEMA_REQUIRED_HINT = "Falta: esquema.";

const schemaOptionsOf = (schemas: readonly string[]): SearchableSelectOption[] =>
  schemas.map((name) => ({ name, label: name }));

const tableOptionsOf = (tables: readonly CatalogTable[]): SearchableSelectOption[] =>
  tables.map((table) => ({ name: table.name, label: labelOf(table.name, table.kind) }));

const connectionHintOf = (connection: DbConnectionValues): string | null => {
  const missing = missingConnectionFieldsOf(connection);
  return missing.length === 0 ? null : `Falta: ${missing.join(", ")}.`;
};

const blockedTableHintOf = (connection: DbConnectionValues, schema: string): string | null =>
  connectionHintOf(connection) ?? (schema.trim() === "" ? SCHEMA_REQUIRED_HINT : null);

function noticeOf<TData>(
  query: Pick<UseQueryResult<TData, Error>, "isFetching" | "isError" | "error">
): SearchableSelectNotice | undefined {
  if (query.isFetching) return { type: AlertType.INFO, text: LOADING_MESSAGE, isLoading: true };
  if (query.isError) return { type: AlertType.ERROR, text: query.error?.message || LOAD_FAILED_MESSAGE };
  return undefined;
}

function useRequestedWhileEnabled(disabledHint: string | null) {
  const [isRequested, setIsRequested] = useState(false);
  if (disabledHint !== null && isRequested) {
    setIsRequested(false);
  }
  return { isRequested, setIsRequested };
}

function useSchemaPicker(connection: DbConnectionValues): DbCatalogPicker {
  const disabledHint = connectionHintOf(connection);
  const { isRequested, setIsRequested } = useRequestedWhileEnabled(disabledHint);
  const query = useDbSchemasQuery(connection, isRequested);
  return {
    options: schemaOptionsOf(query.data ?? []),
    notice: noticeOf(query),
    disabledHint,
    onOpenChange: setIsRequested,
  };
}

const missingSchemaNoticeOf = (listing: TableListing | undefined, schema: string): SearchableSelectNotice | undefined =>
  listing && !listing.schemaExists ? { type: AlertType.ERROR, text: schemaMissingMessage(schema) } : undefined;

function useTablePicker(connection: DbConnectionValues, schema: string): DbCatalogPicker {
  const disabledHint = blockedTableHintOf(connection, schema);
  const { isRequested, setIsRequested } = useRequestedWhileEnabled(disabledHint);
  const query = useDbTablesQuery(connection, schema, isRequested);
  return {
    options: tableOptionsOf(query.data?.tables ?? []),
    notice: noticeOf(query) ?? missingSchemaNoticeOf(query.data, schema),
    disabledHint,
    onOpenChange: setIsRequested,
  };
}

export function useDbCatalogPickers(config: DbConfig) {
  const connection = connectionValuesOf(config);
  return {
    schemas: useSchemaPicker(connection),
    tables: useTablePicker(connection, config.schema_name),
  };
}
