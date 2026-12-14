import { describe, expect, it } from "vitest";
import { parseLocalidadesMdmStartRequest } from "@/modules/routine-jobs/api/localidadesMdmRequestParsing";
import { RequestInvalidError } from "@/modules/routine-jobs/api/requestParsing";
import {
  CATALOG_TABLE_ROLES,
  LOCALIDADES_CONFIRM_REQUIRED_MESSAGE,
  LOCALIDADES_DEFAULT_TABLES,
  LOCALIDADES_MDM_STAGE,
  LOCALIDADES_MDM_TABLE_ROLE,
  LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE,
  UNMAPPED_TABLE_ROLES,
} from "@/modules/routine-jobs/jobs/localidades-mdm/constants";

const PASSWORD = "Loc-mdm!pw";

type Body = Record<string, unknown>;

const connection = { host: "db.local", port: "5432", db_name: "gis", user: "gis_user", password: PASSWORD };

const tablesFor = (roles: readonly string[]): Record<string, { schema: string; table: string }> =>
  Object.fromEntries(roles.map((role) => [role, { ...LOCALIDADES_DEFAULT_TABLES[role as keyof typeof LOCALIDADES_DEFAULT_TABLES] }]));

const catalogBody = (overrides: Body = {}): Body => ({
  connection,
  stage: LOCALIDADES_MDM_STAGE.CATALOG,
  tables: tablesFor(CATALOG_TABLE_ROLES),
  catalog: { fileName: "LocalityCatalog-v1.31.xlsx", rows: [{ code: "AAAAA", name: "Alfa", isoCode: "AA" }] },
  mapping: { fileName: "LocalityMapping-v1.31.xlsx", rows: [{ code: "AAAAA", system: "ACM", systemCode: 12 }] },
  dryRun: true,
  confirm: false,
  ...overrides,
});

const unmappedBody = (overrides: Body = {}): Body => ({
  connection,
  stage: LOCALIDADES_MDM_STAGE.UNMAPPED,
  tables: tablesFor(UNMAPPED_TABLE_ROLES),
  dryRun: true,
  confirm: false,
  ...overrides,
});

const messageOf = (body: Body): string => {
  try {
    parseLocalidadesMdmStartRequest(body as Parameters<typeof parseLocalidadesMdmStartRequest>[0]);
  } catch (error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
  return "";
};

describe("parseLocalidadesMdmStartRequest (LM-2, LM-3, LM-6, LM-10, LM-15)", () => {
  it("should accept the unmapped stage with its tables alone, without any file rows", () => {
    const params = parseLocalidadesMdmStartRequest(unmappedBody() as Parameters<typeof parseLocalidadesMdmStartRequest>[0]);

    expect(params.stage).toBe(LOCALIDADES_MDM_STAGE.UNMAPPED);
    if (params.stage !== LOCALIDADES_MDM_STAGE.UNMAPPED) throw new Error("expected the unmapped stage");
    expect(params.dryRun).toBe(true);
    expect(params.tables[LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO]).toEqual(LOCALIDADES_DEFAULT_TABLES[LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO]);
  });

  it("should accept a catalog body with rows, and reject an unknown stage or catalog rows that are not a list", () => {
    expect(() => parseLocalidadesMdmStartRequest(catalogBody() as Parameters<typeof parseLocalidadesMdmStartRequest>[0])).not.toThrow();

    expect(() => parseLocalidadesMdmStartRequest(catalogBody({ stage: "otra" }) as never)).toThrow(RequestInvalidError);
    expect(() =>
      parseLocalidadesMdmStartRequest(catalogBody({ catalog: { fileName: "x.xls", rows: "no es lista" } }) as never)
    ).toThrow(RequestInvalidError);
  });

  it("should reject a mapping where some rows lack systemCode with a Spanish error naming the column, and accept a complete set", () => {
    const incomplete = catalogBody({
      mapping: {
        fileName: "LocalityMapping-v1.31.xlsx",
        rows: [
          { code: "AAAAA", system: "ACM", systemCode: 12 },
          { code: "AAAAA", system: "TLK" },
        ],
      },
    });
    const complete = catalogBody({
      mapping: {
        fileName: "LocalityMapping-v1.31.xlsx",
        rows: [
          { code: "AAAAA", system: "ACM", systemCode: 12 },
          { code: "AAAAA", system: "TLK", systemCode: null },
        ],
      },
    });

    expect(messageOf(incomplete)).toBe('El archivo de asignación no tiene la columna "systemCode" en todas sus filas.');
    expect(() => parseLocalidadesMdmStartRequest(complete as never)).not.toThrow();
  });

  it("should require the confirmation of the stage for a real run, with its own Spanish message and no password", () => {
    expect(() => parseLocalidadesMdmStartRequest(catalogBody({ dryRun: false, confirm: false }) as never)).toThrow(RequestInvalidError);
    expect(messageOf(catalogBody({ dryRun: false, confirm: false }))).toBe(LOCALIDADES_CONFIRM_REQUIRED_MESSAGE);
    expect(messageOf(unmappedBody({ dryRun: false, confirm: false }))).toBe(LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE);
    expect(messageOf(unmappedBody({ dryRun: false, confirm: false }))).not.toContain(PASSWORD);
  });
});
