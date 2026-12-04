import { NextResponse } from "next/server";
import { Client } from "pg";
import { DbCatalogKind } from "@/core/types/db";
import {
  listSchemas,
  listTables,
  type CatalogQuerySession,
} from "@/core/services/server/tableCatalog/tableCatalog";

const isCatalogKind = (value: unknown): value is DbCatalogKind =>
  value === DbCatalogKind.SCHEMAS || value === DbCatalogKind.TABLES;

function validationMessageOf(body: { db_name?: unknown; user?: unknown; kind?: unknown; schema_name?: unknown }): string | null {
  if (!body.db_name || !body.user) {
    return "Faltan parámetros requeridos (db_name, user).";
  }
  if (!isCatalogKind(body.kind)) {
    return "El campo kind debe ser schemas o tables.";
  }
  if (body.kind === DbCatalogKind.TABLES && !body.schema_name) {
    return "Falta el esquema (schema_name) para listar sus tablas.";
  }
  return null;
}

function sessionOf(client: Client): CatalogQuerySession {
  return {
    query: async (sql, values) => {
      const result = await client.query(sql, values);
      return { rows: result.rows, rowCount: result.rowCount ?? undefined };
    },
  };
}

async function loadCatalog(session: CatalogQuerySession, kind: DbCatalogKind, schema: string) {
  if (kind === DbCatalogKind.SCHEMAS) {
    return { schemas: await listSchemas(session) };
  }
  const listing = await listTables(session, schema);
  return { schemaExists: listing.schemaExists, tables: listing.tables };
}

async function closeClient(client: Client): Promise<void> {
  try {
    await client.end();
  } catch {
    return;
  }
}

/**
 * Lists the schemas of the database, or the tables and views of one schema, for the connection form pickers.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validation = validationMessageOf(body);
    if (validation) {
      return NextResponse.json({ success: false, error: validation }, { status: 400 });
    }

    const { host, port, db_name, user, password, kind, schema_name } = body;
    const client = new Client({
      host: host || "localhost",
      port: Number(port) || 5432,
      database: db_name,
      user,
      password,
      connectionTimeoutMillis: 5000,
    });

    await client.connect();
    try {
      const payload = await loadCatalog(sessionOf(client), kind, String(schema_name ?? ""));
      return NextResponse.json({ success: true, ...payload });
    } finally {
      await closeClient(client);
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error al consultar el catálogo de la base de datos.";
    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
