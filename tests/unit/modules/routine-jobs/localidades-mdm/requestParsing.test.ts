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
    expect(params.tables[LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]).toEqual(LOCALIDADES_DEFAULT_TABLES[LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]);
  });

  it("should refuse a retired unmapped role with the Spanish message naming it", () => {
    const retired = unmappedBody({
      tables: { ...tablesFor(UNMAPPED_TABLE_ROLES), "localidades-mdm-geometria": { schema: "carto", table: "locality_mdm_geometria" } },
    });

    expect(() => parseLocalidadesMdmStartRequest(retired as never)).toThrow(RequestInvalidError);
    expect(messageOf(retired)).toBe(
      "Los roles localidades-mdm-geometria ya no existen en la etapa Geometrías: quítelos de la petición."
    );
  });

  it("should refuse the retired Correo role with the Spanish message naming it", () => {
    const retired = unmappedBody({
      tables: { ...tablesFor(UNMAPPED_TABLE_ROLES), "localidades-mdm-correo": { schema: "bdj_carto", table: "correo_localidades_no_oficial" } },
    });

    expect(messageOf(retired)).toBe("Los roles localidades-mdm-correo ya no existen en la etapa Geometrías: quítelos de la petición.");
  });

  it("should accept an optional shapefile and refuse more than 5000 features or more than 8 MB with a Spanish error", () => {
    const feature = { line: 1, code: "AA001", name: "Alfa", geometry: { type: "Polygon", coordinates: [[[0, 0]]] } };
    const shapes = (features: unknown[]): Body => ({ fileName: "localidades.shp", srid: 4326, label: "Shape CGEO", features, accepted: [1] });

    const valid = parseLocalidadesMdmStartRequest(unmappedBody({ shapes: shapes([feature]) }) as never);
    if (valid.stage !== LOCALIDADES_MDM_STAGE.UNMAPPED) throw new Error("expected the unmapped stage");
    expect(valid.shapes?.features).toHaveLength(1);
    expect(messageOf(unmappedBody({ shapes: shapes(Array.from({ length: 5001 }, (_, index) => ({ ...feature, line: index + 1 }))) }))).toBe(
      "El archivo de forma tiene más de 5000 registros: divídalo en partes."
    );
    expect(
      messageOf(unmappedBody({ shapes: shapes([{ ...feature, geometry: { type: "Polygon", coordinates: ["x".repeat(8_000_000)] } }]) }))
    ).toBe("El archivo de forma es demasiado grande para cargarlo con la carga (máximo 8 MB de datos). Divídalo en partes.");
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

  it("should accept choices with a known source and reject a choice whose source is unknown with a Spanish error", () => {
    const valid = unmappedBody({ choices: [{ code: "AAAAA", source: "ine", id: 7 }] });
    const badSource = unmappedBody({ choices: [{ code: "AAAAA", source: "otra", id: "7" }] });

    const params = parseLocalidadesMdmStartRequest(valid as Parameters<typeof parseLocalidadesMdmStartRequest>[0]);

    expect(params.stage).toBe(LOCALIDADES_MDM_STAGE.UNMAPPED);
    if (params.stage !== LOCALIDADES_MDM_STAGE.UNMAPPED) throw new Error("expected the unmapped stage");
    expect(params.choices).toEqual([{ code: "AAAAA", source: "ine", id: "7" }]);
    expect(() => parseLocalidadesMdmStartRequest(badSource as never)).toThrow(RequestInvalidError);
    expect(messageOf(badSource)).toBe("El campo source debe ser ine.");
  });

  it("should require the confirmation of the stage for a real run, with its own Spanish message and no password", () => {
    expect(() => parseLocalidadesMdmStartRequest(catalogBody({ dryRun: false, confirm: false }) as never)).toThrow(RequestInvalidError);
    expect(messageOf(catalogBody({ dryRun: false, confirm: false }))).toBe(LOCALIDADES_CONFIRM_REQUIRED_MESSAGE);
    expect(messageOf(unmappedBody({ dryRun: false, confirm: false }))).toBe(LOCALIDADES_UNMAPPED_CONFIRM_REQUIRED_MESSAGE);
    expect(messageOf(unmappedBody({ dryRun: false, confirm: false }))).not.toContain(PASSWORD);
  });
});
