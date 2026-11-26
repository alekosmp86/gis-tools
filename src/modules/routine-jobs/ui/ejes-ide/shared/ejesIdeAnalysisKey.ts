import { EJES_ROLES } from "../../../jobs/ejes-ide/constants";
import type { EjesStartRequest } from "./ejesIdeClientTypes";

/**
 * The connection, the tables, the department and the twin picks and manual splits an analysis was made with. The analysis sees the picks and
 * splits the load will, so changing one needs a new analysis. The accepted rows and the point choices are not part of it: the load applies them itself.
 */
export const ejesAnalysisKeyOf = (request: Pick<EjesStartRequest, "connection" | "tables" | "department" | "accepted">): string => {
  const { host, port, db_name: database, user } = request.connection;
  const tables = EJES_ROLES.map((role) => `${request.tables[role].schema}.${request.tables[role].table}`);
  const inputs = [request.accepted?.twinPicks ?? [], request.accepted?.manualSplits ?? []];
  return JSON.stringify([host, port, database, user, request.department ?? null, ...tables, ...inputs]);
};
