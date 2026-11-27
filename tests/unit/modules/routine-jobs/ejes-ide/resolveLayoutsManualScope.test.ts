import { describe, expect, it } from "vitest";
import type { CatalogQuerySession } from "@/core/services/server/tableCatalog/tableCatalog";
import {
  ADDRESS_COLUMN,
  DEPARTMENTS_COLUMN,
  EJES_DEFAULT_TABLES,
  EJES_REQUIRED_COLUMNS_BY_ROLE,
  EJES_ROLES,
  EJES_STAGING_COLUMN,
  EJES_TABLE_ROLE,
  PADRON_COLUMN,
  ROAD_SECTION_COLUMN,
  LOCALITIES_COLUMN,
  type EjesTableRole,
} from "@/modules/routine-jobs/jobs/ejes-ide/constants";
import { resolveEjesLayouts } from "@/modules/routine-jobs/jobs/ejes-ide/services/resolveLayouts";
import type { EjesAccepted, EjesParams } from "@/modules/routine-jobs/jobs/ejes-ide/types";

const DEPARTMENT = "TACUAREMBO";
const GEOMETRY_TYPE = "geometry(MultiPolygon,32721)";
const GEOMETRY_COLUMNS = new Set<string>([
  EJES_STAGING_COLUMN.GEOM,
  ROAD_SECTION_COLUMN.GEOMETRY,
  LOCALITIES_COLUMN.GEOM,
  DEPARTMENTS_COLUMN.GEOM,
  PADRON_COLUMN.GEOMETRY,
  ADDRESS_COLUMN.GEOMETRY,
]);

const TABLE_ROLE_BY_NAME = new Map<string, EjesTableRole>(
  EJES_ROLES.map((role) => [EJES_DEFAULT_TABLES[role].table, role])
);

/** Every table has its required columns; the geometry columns are SRID 32721. The count queries answer one row so the department checks pass. */
function sessionOf(): CatalogQuerySession {
  return {
    async query(sql: string, values?: unknown[]) {
      if (sql.includes("format_type(a.atttypid")) {
        const role = TABLE_ROLE_BY_NAME.get(String(values?.[1]));
        if (role === undefined) return { rows: [] };
        return {
          rows: EJES_REQUIRED_COLUMNS_BY_ROLE[role].map((column_name) => ({
            column_name,
            data_type: GEOMETRY_COLUMNS.has(column_name) ? GEOMETRY_TYPE : "text",
            is_nullable: true,
            column_default: null,
          })),
        };
      }
      return { rows: sql.includes("count(*) AS n") ? [{ n: 1 }] : [] };
    },
  } as CatalogQuerySession;
}

const paramsWith = (department: string | null, accepted?: Partial<EjesAccepted>): EjesParams =>
  ({
    tables: EJES_DEFAULT_TABLES,
    department,
    accepted: accepted === undefined ? undefined : { manualSplits: [], ...accepted },
  }) as unknown as EjesParams;

const splitWith = (oldRef: string, newRefs: string[]) => ({ oldRef, newRefs });

const UNION = "UNION SELECT";

const unionsIn = (scope: string | undefined): number => (scope ?? "").split(UNION).length - 1;

describe("resolveEjesLayouts department scope with manual split references (ejes-ide)", () => {
  it("should scope the staging and road section by the department alone when there are no manual splits", async () => {
    const { layouts } = await resolveEjesLayouts(sessionOf(), paramsWith(DEPARTMENT, { manualSplits: [] }));

    expect(layouts[EJES_TABLE_ROLE.STAGING].scopeWhere).toBeDefined();
    expect(layouts[EJES_TABLE_ROLE.ROAD_SECTION].scopeWhere).toBeDefined();
    expect(unionsIn(layouts[EJES_TABLE_ROLE.STAGING].scopeWhere)).toBe(1);
    expect(unionsIn(layouts[EJES_TABLE_ROLE.ROAD_SECTION].scopeWhere)).toBe(1);
  });

  it("should keep the scope of the department unchanged when the run has no manual splits, with the same department polygon", async () => {
    const without = await resolveEjesLayouts(sessionOf(), paramsWith(DEPARTMENT));
    const withEmpty = await resolveEjesLayouts(sessionOf(), paramsWith(DEPARTMENT, { manualSplits: [] }));

    expect(withEmpty.layouts[EJES_TABLE_ROLE.STAGING].scopeWhere).toBe(without.layouts[EJES_TABLE_ROLE.STAGING].scopeWhere);
    expect(withEmpty.layouts[EJES_TABLE_ROLE.ROAD_SECTION].scopeWhere).toBe(without.layouts[EJES_TABLE_ROLE.ROAD_SECTION].scopeWhere);
  });

  it("should include the old and the new references of a manual split in the staging scope, outside the department", async () => {
    const { layouts } = await resolveEjesLayouts(
      sessionOf(),
      paramsWith(DEPARTMENT, { manualSplits: [splitWith("961003", ["1041119", "1041120"])] })
    );

    const scope = layouts[EJES_TABLE_ROLE.STAGING].scopeWhere ?? "";
    expect(scope).toContain("'961003'");
    expect(scope).toContain("'1041119'");
    expect(scope).toContain("'1041120'");
  });

  it("should include the references of a manual split in the road section scope too", async () => {
    const { layouts } = await resolveEjesLayouts(
      sessionOf(),
      paramsWith(DEPARTMENT, { manualSplits: [splitWith("961003", ["1041119", "1041120"])] })
    );

    const scope = layouts[EJES_TABLE_ROLE.ROAD_SECTION].scopeWhere ?? "";
    expect(scope).toContain("'961003'");
    expect(scope).toContain("'1041119'");
    expect(scope).toContain("'1041120'");
  });

  it("should add exactly one union term per distinct reference of the manual splits", async () => {
    const { layouts } = await resolveEjesLayouts(
      sessionOf(),
      paramsWith(DEPARTMENT, { manualSplits: [splitWith("961003", ["1041119", "1041120"]), splitWith("961004", ["1041120"])] })
    );

    expect(unionsIn(layouts[EJES_TABLE_ROLE.STAGING].scopeWhere)).toBe(1 + 4);
    expect(unionsIn(layouts[EJES_TABLE_ROLE.ROAD_SECTION].scopeWhere)).toBe(1 + 4);
  });

  it("should only append union terms to the department scope when manual splits are present", async () => {
    const without = await resolveEjesLayouts(sessionOf(), paramsWith(DEPARTMENT));
    const withSplit = await resolveEjesLayouts(sessionOf(), paramsWith(DEPARTMENT, { manualSplits: [splitWith("961003", ["1041119"])] }));

    const base = without.layouts[EJES_TABLE_ROLE.STAGING].scopeWhere ?? "";
    const extended = withSplit.layouts[EJES_TABLE_ROLE.STAGING].scopeWhere ?? "";
    expect(base.endsWith(")")).toBe(true);
    expect(extended.startsWith(base.slice(0, -1) + " UNION SELECT ")).toBe(true);
  });

  it("should not add a reference of a manual split that is named twice to the scope twice", async () => {
    const { layouts } = await resolveEjesLayouts(
      sessionOf(),
      paramsWith(DEPARTMENT, { manualSplits: [splitWith("961003", ["1041119"]), splitWith("961003", ["1041119"])] })
    );

    expect(unionsIn(layouts[EJES_TABLE_ROLE.STAGING].scopeWhere)).toBe(1 + 2);
  });

  it("should leave the layouts unscoped when the run has no department, even with manual splits", async () => {
    const { layouts } = await resolveEjesLayouts(
      sessionOf(),
      paramsWith(null, { manualSplits: [splitWith("961003", ["1041119"])] })
    );

    expect(layouts[EJES_TABLE_ROLE.STAGING].scopeWhere).toBeUndefined();
    expect(layouts[EJES_TABLE_ROLE.ROAD_SECTION].scopeWhere).toBeUndefined();
  });

  it("should refuse a department that is not in the departments table, whatever the manual splits", async () => {
    const session = {
      async query(sql: string, values?: unknown[]) {
        if (sql.includes("count(*) AS n") && sql.includes("mv_country_province")) return { rows: [{ n: 0 }] };
        return sessionOf().query(sql, values);
      },
    } as CatalogQuerySession;

    await expect(
      resolveEjesLayouts(session, paramsWith(DEPARTMENT, { manualSplits: [splitWith("961003", ["1041119"])] }))
    ).rejects.toThrow(`El departamento ${DEPARTMENT} no está en la tabla de departamentos.`);
  });
});
