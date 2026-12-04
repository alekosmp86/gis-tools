import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/db/catalog/route";
import { FakeClient, jsonReq } from "../records/pgFake";

vi.mock("pg", async () => {
  const m = await import("../records/pgFake");
  return { Client: m.FakeClient };
});

const BASE = { host: "db.internal", port: "5433", db_name: "gis", user: "ingest", password: "s3cret" };
const MISSING_CONNECTION_MSG = "Faltan parámetros requeridos (db_name, user).";
const MISSING_SCHEMA_MSG = "Falta el esquema (schema_name) para listar sus tablas.";

describe("POST /api/db/catalog", () => {
  beforeEach(() => {
    FakeClient.reset();
  });

  describe("validation", () => {
    it("should return 400 without opening a connection when db_name is missing", async () => {
      const body = { ...BASE, kind: "schemas" } as Record<string, unknown>;
      delete body.db_name;

      const res = await POST(jsonReq(body));

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ success: false, error: MISSING_CONNECTION_MSG });
      expect(FakeClient.instances).toHaveLength(0);
    });

    it("should return 400 without opening a connection when listing tables without schema_name", async () => {
      const res = await POST(jsonReq({ ...BASE, kind: "tables" }));

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ success: false, error: MISSING_SCHEMA_MSG });
      expect(FakeClient.instances).toHaveLength(0);
    });
  });

  describe("schemas", () => {
    it("should return the schema names of the database", async () => {
      FakeClient.responder = () => ({ rows: [{ schema_name: "geo" }] });

      const res = await POST(jsonReq({ ...BASE, kind: "schemas" }));

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ success: true, schemas: ["geo"] });
    });
  });

  describe("tables", () => {
    it("should return the tables of the schema with schemaExists true", async () => {
      FakeClient.responder = (sql) =>
        /pg_class/.test(sql)
          ? { rows: [{ name: "clientes", kind: "TABLE" }, { name: "v_clientes", kind: "VIEW" }] }
          : { rows: [{ schema_name: "geo" }] };

      const res = await POST(jsonReq({ ...BASE, kind: "tables", schema_name: "geo" }));

      expect(await res.json()).toEqual({
        success: true,
        schemaExists: true,
        tables: [
          { name: "clientes", kind: "TABLE" },
          { name: "v_clientes", kind: "VIEW" },
        ],
      });
    });
  });

  describe("client lifecycle", () => {
    it("should return 500 and close the client when the catalog query fails", async () => {
      FakeClient.responder = () => {
        throw new Error("permission denied for schema pg_catalog");
      };

      const res = await POST(jsonReq({ ...BASE, kind: "schemas" }));

      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ success: false, error: "permission denied for schema pg_catalog" });
      expect(FakeClient.instances[0].end).toHaveBeenCalledTimes(1);
    });
  });
});
