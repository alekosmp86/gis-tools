import { MapFeatureNotFoundError } from "../jobs/actualizar-padron/domain/geometryMap";
import { openPgRunSession } from "../jobs/cargar-padrones/services/openPgSession";
import type { RunDeps } from "../jobs/cargar-padrones/types";
import {
  readLocalidadCandidateGeometry,
  readLocalidadCandidates,
} from "../jobs/localidades-mdm/services/readLocalidadCandidates";
import {
  parseLocalidadesMdmCandidateGeometryRequest,
  parseLocalidadesMdmCandidatesRequest,
} from "./localidadesMdmRequestParsing";
import { failure, HTTP_STATUS, jsonResponse, scrubText } from "./jobHttp";
import { readJsonRecord, RequestInvalidError } from "./requestParsing";

const TIMEOUT_MESSAGE = "La lectura de las localidades tardó demasiado. Pruebe de nuevo.";
const READ_FAILED_PREFIX = "No se pudieron leer las localidades para elegir el código";
const TIMEOUT_REASON = /statement timeout/i;

const defaultDeps: RunDeps = { openSession: openPgRunSession, now: Date.now };

function candidateFailure(error: unknown, secret: string): Response {
  if (error instanceof RequestInvalidError) return failure(HTTP_STATUS.BAD_REQUEST, error.message);
  if (error instanceof MapFeatureNotFoundError) return failure(HTTP_STATUS.NOT_FOUND, error.message);
  const reason = error instanceof Error ? error.message : String(error);
  const text = TIMEOUT_REASON.test(reason) ? TIMEOUT_MESSAGE : `${READ_FAILED_PREFIX}: ${reason}`;
  return failure(HTTP_STATUS.SERVER_ERROR, scrubText(text, secret));
}

/** Read-only: every place with a shape, from the INE units. The password is never logged or echoed. */
export async function readLocalidadesMdmCandidates(request: Request, deps: RunDeps = defaultDeps): Promise<Response> {
  let secret = "";
  try {
    const params = parseLocalidadesMdmCandidatesRequest(await readJsonRecord(request));
    secret = params.config.password ?? "";
    const reply = await readLocalidadCandidates(params, deps);
    return jsonResponse({ success: true, ...reply });
  } catch (error: unknown) {
    return candidateFailure(error, secret);
  }
}

/** Read-only: one candidate's outline in WGS84. The password is never logged or echoed. */
export async function readLocalidadesMdmCandidateGeometry(request: Request, deps: RunDeps = defaultDeps): Promise<Response> {
  let secret = "";
  try {
    const params = parseLocalidadesMdmCandidateGeometryRequest(await readJsonRecord(request));
    secret = params.config.password ?? "";
    const geometry = await readLocalidadCandidateGeometry(params, deps);
    return jsonResponse({ success: true, geometry });
  } catch (error: unknown) {
    return candidateFailure(error, secret);
  }
}
