import { useQuery } from "@tanstack/react-query";
import {
  DbCatalogKind,
  type DbConfig,
  type DbSchemasResponse,
  type DbTablesResponse,
} from "@/core/types/db";
import type { TableListing } from "@/core/types/tableCatalog";

export interface DbConnectionValues {
  host: string;
  port: string;
  db_name: string;
  user: string;
  password: string;
}

interface DbCatalogRequest extends DbConnectionValues {
  kind: DbCatalogKind;
  schema_name?: string;
}

const FETCH_FAILED_MESSAGE = "No se pudo consultar la base de datos.";

export const connectionValuesOf = (config: DbConfig): DbConnectionValues => ({
  host: config.host,
  port: config.port,
  db_name: config.db_name,
  user: config.user,
  password: config.password ?? "",
});

const CONNECTION_FIELDS: ReadonlyArray<{ field: keyof DbConnectionValues; label: string }> = [
  { field: "host", label: "host" },
  { field: "port", label: "puerto" },
  { field: "db_name", label: "base de datos" },
  { field: "user", label: "usuario" },
  { field: "password", label: "contraseña" },
];

export const missingConnectionFieldsOf = (connection: DbConnectionValues): string[] =>
  CONNECTION_FIELDS.filter(({ field }) => connection[field].trim() === "").map(({ label }) => label);

export const isConnectionComplete = (connection: DbConnectionValues): boolean =>
  missingConnectionFieldsOf(connection).length === 0;

async function postCatalog<TResponse extends { success: boolean; error?: string }>(
  request: DbCatalogRequest
): Promise<TResponse> {
  const response = await fetch("/api/db/catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const data = (await response.json()) as TResponse;
  if (!response.ok || !data.success) {
    throw new Error(data.error || FETCH_FAILED_MESSAGE);
  }
  return data;
}

async function fetchDbSchemas(connection: DbConnectionValues): Promise<string[]> {
  const data = await postCatalog<DbSchemasResponse>({ ...connection, kind: DbCatalogKind.SCHEMAS });
  return data.schemas;
}

async function fetchDbTables(connection: DbConnectionValues, schema: string): Promise<TableListing> {
  const data = await postCatalog<DbTablesResponse>({
    ...connection,
    kind: DbCatalogKind.TABLES,
    schema_name: schema,
  });
  return { schemaExists: data.schemaExists, tables: data.tables };
}

/**
 * Schema and table lists are cached per connection values (and schema for tables) and never go stale,
 * so a list answered for other values is never served. Queries stay disabled until `isRequested`
 * (the picker has been opened) so credentials typed in the form do not trigger requests.
 */
export function useDbSchemasQuery(connection: DbConnectionValues, isRequested: boolean) {
  return useQuery({
    queryKey: ["db-catalog", DbCatalogKind.SCHEMAS, connection],
    queryFn: () => fetchDbSchemas(connection),
    enabled: isRequested && isConnectionComplete(connection),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

export function useDbTablesQuery(connection: DbConnectionValues, schema: string, isRequested: boolean) {
  return useQuery({
    queryKey: ["db-catalog", DbCatalogKind.TABLES, connection, schema],
    queryFn: () => fetchDbTables(connection, schema),
    enabled: isRequested && isConnectionComplete(connection) && schema.trim() !== "",
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}
