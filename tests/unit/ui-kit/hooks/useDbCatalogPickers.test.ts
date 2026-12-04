import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbConfig } from "@/core/types/db";
import { useDbCatalogPickers } from "@/ui-kit/hooks/useDbCatalogPickers";

const queryState = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useState: (initial: unknown) => [initial, () => undefined] };
});

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => queryState.result,
}));

const configOf = (overrides: Partial<Record<keyof DbConfig, string>> = {}, schemaName = "geo"): DbConfig =>
  ({
    host: "db.internal",
    port: "5432",
    db_name: "gis",
    user: "ingest",
    password: "s3cret",
    schema_name: schemaName,
    ...overrides,
  }) as unknown as DbConfig;

describe("useDbCatalogPickers", () => {
  beforeEach(() => {
    queryState.result = { data: undefined, isFetching: false, isError: false, error: null };
  });

  it("should disable the pickers and list the missing connection fields when host and password are blank", () => {
    const pickers = useDbCatalogPickers(configOf({ host: " ", password: "" }));

    expect(pickers.schemas.disabledHint).toBe("Falta: host, contraseña.");
    expect(pickers.tables.disabledHint).toBe("Falta: host, contraseña.");
  });

  it("should enable both pickers when host, port, database, user, password and schema are all filled", () => {
    const pickers = useDbCatalogPickers(configOf());

    expect(pickers.schemas.disabledHint).toBeNull();
    expect(pickers.tables.disabledHint).toBeNull();
  });

  it("should enable the schema picker and wait for a schema in the table picker when the connection is complete and no schema is selected", () => {
    const pickers = useDbCatalogPickers(configOf({}, "  "));

    expect(pickers.schemas.disabledHint).toBeNull();
    expect(pickers.tables.disabledHint).toBe("Falta: esquema.");
  });
});
