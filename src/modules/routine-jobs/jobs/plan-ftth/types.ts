import type { DbConfig } from "@/core/types/db";
import type { StepTiming } from "../cargar-padrones/types";
import type { TableRevertBackup } from "../shared/revertBackup";

export interface PlanFtthParams {
  config: DbConfig;
  kml: string;
  year: string;
  schema: string;
  dryRun: boolean;
  confirm: boolean;
}

export interface PlanFtthPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface PlanFtthRow {
  conca: string;
  edificio: string;
  cable: string;
  cd_zona: string;
  plan: string;
  fuente_geom: string | null;
  geom: PlanFtthPolygon;
}

export interface PlanFtthPlacemark {
  conca: string;
  description: string | null;
}

export interface PlanFtthKmlExport {
  token: string;
  fileName: string;
  bytes: number;
  placemarks: number;
}

export interface PlanFtthResult {
  dryRun: boolean;
  targetModified: boolean;
  outcomeUnknown: boolean;
  table: string;
  tableExisted: boolean;
  tableCreated: boolean;
  tableWouldBeCreated: boolean;
  rowsBefore: number;
  inserted: number;
  placemarks: PlanFtthPlacemark[];
  warnings: string[];
  blockers: string[];
  backup?: TableRevertBackup;
  kmlExport?: PlanFtthKmlExport;
  stepTimings: StepTiming[];
}
