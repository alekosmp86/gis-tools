import { PLAN_FTTH_CONFIRM_REQUIRED_MESSAGE, PLAN_FTTH_DEFAULT_SCHEMA, KML_MAX_CHARACTERS } from "../jobs/plan-ftth/constants";
import type { PlanFtthParams } from "../jobs/plan-ftth/types";
import {
  invalid,
  parseConnection,
  readBoolean,
  readRequiredText,
  toDbConfig,
  type JsonRecord,
} from "./requestParsing";

const YEAR_PATTERN = /^\d{4}$/;

function readKml(body: JsonRecord): string {
  const kml = readRequiredText(body, "kml");
  if (kml.length > KML_MAX_CHARACTERS) throw invalid("El archivo KML supera el tamaño máximo de 5 MB.");
  return kml;
}

function readYear(body: JsonRecord): string {
  const value = body.year;
  const year = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!YEAR_PATTERN.test(year)) throw invalid("El campo year debe ser un año de cuatro dígitos.");
  return year;
}

function readSchema(body: JsonRecord): string {
  return body.schema === undefined ? PLAN_FTTH_DEFAULT_SCHEMA : readRequiredText(body, "schema");
}

export function parsePlanFtthStartRequest(body: JsonRecord): PlanFtthParams {
  const params: PlanFtthParams = {
    config: toDbConfig(parseConnection(body)),
    kml: readKml(body),
    year: readYear(body),
    schema: readSchema(body),
    dryRun: readBoolean(body, "dryRun"),
    confirm: readBoolean(body, "confirm"),
  };
  if (!params.dryRun && !params.confirm) throw invalid(PLAN_FTTH_CONFIRM_REQUIRED_MESSAGE);
  return params;
}
