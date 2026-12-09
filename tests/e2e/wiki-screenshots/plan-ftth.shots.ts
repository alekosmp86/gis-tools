import type { Page } from "@playwright/test";
import { test, expect } from "../support/testFixture";
import { shotMain } from "./wizardShotHelpers";
import { FAKE_CONNECTION } from "./routine-jobs.mocks";
import { mockPlanFtthApi, PLAN_FTTH_KML } from "./plan-ftth.mocks";

const TOOL = "routine-jobs";
const TOOL_URL = "/tools/m/routine-jobs";
const RESULT_TIMEOUT = 20_000;
const KML_NAME = "PLAN_FTTH_2026.kml";

async function shot(page: Page, name: string): Promise<void> {
  await shotMain(page, TOOL, name);
}

async function openConnection(page: Page): Promise<void> {
  await page.goto(TOOL_URL);
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "Carga Plan FTTH (KML)", exact: true }) });
  await card.getByRole("button", { name: "Abrir" }).click();
  await page.getByLabel("Servidor", { exact: true }).fill(FAKE_CONNECTION.host);
  await page.getByLabel("Base de datos", { exact: true }).fill(FAKE_CONNECTION.db_name);
  await page.getByLabel("Usuario", { exact: true }).fill(FAKE_CONNECTION.user);
  await page.getByLabel("Contraseña", { exact: true }).fill(FAKE_CONNECTION.password);
}

async function goNext(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Continuar al Paso/ }).click();
}

async function openFile(page: Page): Promise<void> {
  await openConnection(page);
  await goNext(page);
}

async function chooseKml(page: Page): Promise<void> {
  await page.locator("input[type=file]").setInputFiles({ name: KML_NAME, mimeType: "application/vnd.google-earth.kml+xml", buffer: Buffer.from(PLAN_FTTH_KML) });
  await expect(page.getByText(`Archivo elegido: ${KML_NAME}`)).toBeVisible();
}

async function openReview(page: Page): Promise<void> {
  await openFile(page);
  await chooseKml(page);
  await goNext(page);
  await page.getByLabel("Contraseña de la base de datos", { exact: true }).fill(FAKE_CONNECTION.password);
}

async function openReport(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Ver informe" }).click({ timeout: RESULT_TIMEOUT });
}

test.describe("Wiki screenshots: plan-ftth", () => {
  test("12-plan-ftth-conexion", async ({ page }) => {
    await mockPlanFtthApi(page);
    await openConnection(page);
    await shot(page, "12-plan-ftth-conexion");
  });

  test("13-plan-ftth-archivo", async ({ page }) => {
    await mockPlanFtthApi(page);
    await openFile(page);
    await chooseKml(page);
    await expect(page.getByText("Tabla de destino: public.planftth2026")).toBeVisible();
    await shot(page, "13-plan-ftth-archivo");
  });

  test("14-plan-ftth-revisar", async ({ page }) => {
    await mockPlanFtthApi(page);
    await openReview(page);
    await page.getByRole("checkbox").check();
    await expect(page.getByRole("button", { name: "Cargar ahora" })).toBeEnabled();
    await shot(page, "14-plan-ftth-revisar");
  });

  test("15-plan-ftth-informe-analisis", async ({ page }) => {
    await mockPlanFtthApi(page);
    await openReview(page);
    await page.getByRole("button", { name: "Analizar sin cargar" }).click();
    await openReport(page);
    await expect(page.getByText("Análisis: no se modificó ninguna tabla.")).toBeVisible({ timeout: RESULT_TIMEOUT });
    await shot(page, "15-plan-ftth-informe-analisis");
  });

  test("16-plan-ftth-informe-carga", async ({ page }) => {
    await mockPlanFtthApi(page);
    await openReview(page);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Cargar ahora" }).click();
    await openReport(page);
    await expect(page.getByText("Carga confirmada: la tabla del plan FTTH fue reemplazada.")).toBeVisible({ timeout: RESULT_TIMEOUT });
    await shot(page, "16-plan-ftth-informe-carga");
  });
});
