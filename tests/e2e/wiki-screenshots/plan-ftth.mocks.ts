import type { Page, Route } from "@playwright/test";
import type { PlanFtthResult } from "../../../src/modules/routine-jobs/jobs/plan-ftth/types";
import { plannedPlanFtthStepLabels } from "../../../src/modules/routine-jobs/jobs/plan-ftth/domain/plannedSteps";
import type { PlanFtthJobStatusView } from "../../../src/modules/routine-jobs/ui/shared/clientTypes";

const JOB_ID = "job-plan-ftth-0001";
const TABLE = "public.planftth2026";
const MS_PER_SECOND = 1000;
const PLACEMARK_COUNT = 1204;

export const PLAN_FTTH_KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<Placemark><name>RGN1001|A|ZONA-07</name><description>Plano de obra</description><Polygon><outerBoundaryIs><LinearRing><coordinates>-56.20,-34.90 -56.19,-34.90 -56.19,-34.89 -56.20,-34.89 -56.20,-34.90</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
<Placemark><name>ABC1002|B|ZONA-07</name><description>Plano de obra</description><Polygon><outerBoundaryIs><LinearRing><coordinates>-56.18,-34.90 -56.17,-34.90 -56.17,-34.89 -56.18,-34.89 -56.18,-34.90</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
</Document></kml>`;

const apiPattern = (endpoint: string): RegExp => new RegExp(String.raw`/api/${endpoint}(\?.*)?$`);

const fulfillJson = (route: Route, body: unknown): Promise<void> =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

const KML_MOCK_TOKEN = "kml-ficticio";
const KML_MOCK_YEAR = "2026";
const KML_MOCK_BYTES = 312044;

function resultOf(dryRun: boolean): PlanFtthResult {
  const placemarks = Array.from({ length: PLACEMARK_COUNT }, (_, index) => ({
    conca: `ABC${1000 + index}A`,
    description: index === 0 ? null : "PLANO DE OBRA",
  }));
  return {
    dryRun,
    targetModified: !dryRun,
    outcomeUnknown: false,
    table: TABLE,
    tableExisted: true,
    tableCreated: false,
    tableWouldBeCreated: false,
    rowsBefore: 1180,
    inserted: PLACEMARK_COUNT,
    placemarks,
    warnings: ["Edificio RGN1001 cargado como RNG1001."],
    blockers: [],
    backup: dryRun ? undefined : { token: "respaldo-ficticio", fileName: "plan-ftth-public-planftth2026.sql.gz", bytes: 48213, rows: 1180 },
    ...(dryRun
      ? {}
      : {
          kmlExport: {
            token: KML_MOCK_TOKEN,
            fileName: `Plan_FTTH_${KML_MOCK_YEAR}.kml`,
            bytes: KML_MOCK_BYTES,
            placemarks: PLACEMARK_COUNT,
          },
        }),
    stepTimings: plannedPlanFtthStepLabels({ dryRun }).map((label) => ({ label, ms: 900 })),
  };
}

function jobOf(dryRun: boolean): PlanFtthJobStatusView {
  const startedAt = Date.now() - 20 * MS_PER_SECOND;
  return {
    jobId: JOB_ID,
    state: "DONE",
    step: null,
    dryRun,
    steps: plannedPlanFtthStepLabels({ dryRun }),
    startedAt,
    finishedAt: startedAt + 12 * MS_PER_SECOND,
    result: resultOf(dryRun),
  };
}

export async function mockPlanFtthApi(page: Page): Promise<void> {
  let dryRun = true;
  await page.route(apiPattern("db/catalog"), (route) =>
    fulfillJson(route, { success: true, schemas: ["public", "bdj_carto", "coverage"] }),
  );
  await page.route(apiPattern("m/routine-jobs/plan-ftth/start"), (route) => {
    dryRun = (route.request().postDataJSON() as { dryRun: boolean }).dryRun;
    return fulfillJson(route, { success: true, jobId: JOB_ID });
  });
  await page.route(apiPattern("m/routine-jobs/plan-ftth/status"), (route) =>
    fulfillJson(route, { success: true, job: jobOf(dryRun) }),
  );
  await page.route(apiPattern("m/routine-jobs/plan-ftth/kml"), (route) =>
    route.fulfill({ status: 200, contentType: "application/vnd.google-earth.kml+xml; charset=utf-8", body: PLAN_FTTH_KML }),
  );
  await page.route(apiPattern("m/routine-jobs/actualizar-padron/backup"), (route) =>
    route.fulfill({ status: 200, contentType: "application/gzip", body: Buffer.from("respaldo ficticio") }),
  );
}

