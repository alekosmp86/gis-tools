import type { Geometry } from "geojson";
import { MapFeatureNotFoundError } from "../../actualizar-padron/domain/geometryMap";
import type { RunDeps, RunSession } from "../../cargar-padrones/types";
import { textOf } from "../../shared/rowMapping";
import { withRunSession } from "../../shared/transaction";
import { CANDIDATE_SOURCE, LOCALIDADES_MDM_STAGE, type CandidateSource } from "../constants";
import { buildCandidateGeometrySql, buildCandidatesSql, type CandidateSourceSpec } from "../domain/candidateSql";
import type {
  LocalidadesCandidateGeometryParams,
  LocalidadCandidatesReply,
  LocalidadCandidate,
  LocalidadesCandidatesParams,
  LocalidadesMdmUnmappedParams,
} from "../types";
import { readEligibleRows } from "./unmappedAnalysis";
import { resolveUnmappedLayouts, type UnmappedResolved } from "./unmappedResolve";

const NOT_FOUND_MESSAGE = "No existe la localidad elegida o no tiene geometría.";
const CANDIDATE_RESOLVE = { candidates: true } as const;

/** The unmapped params the resolver reads: every table of the stage, and no choice (the picker reads, it writes nothing). */
const readParamsOf = (params: LocalidadesCandidatesParams): LocalidadesMdmUnmappedParams => ({
  config: params.config,
  stage: LOCALIDADES_MDM_STAGE.UNMAPPED,
  tables: params.tables,
  choices: [],
  shapes: null,
  dryRun: true,
  confirm: false,
});

async function candidatesOf(session: RunSession, spec: CandidateSourceSpec): Promise<LocalidadCandidate[]> {
  const result = await session.query(buildCandidatesSql(spec));
  return result.rows.map((row) => ({
    source: spec.source,
    id: textOf(row.id) ?? "",
    code: textOf(row.code) ?? "",
    name: textOf(row.name),
    department: textOf(row.department),
  }));
}

/** Read-only: every place with a shape from both sources, and the rows that need a code (LM-25), read with the analysis's own rule. */
export function readLocalidadCandidates(params: LocalidadesCandidatesParams, deps: RunDeps): Promise<LocalidadCandidatesReply> {
  return withRunSession(params.config, deps, async (session) => {
    const resolved = await resolveUnmappedLayouts(session, readParamsOf(params), CANDIDATE_RESOLVE);
    // One pg client: reads are awaited in turn, so they never overlap.
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    const eligible = await readEligibleRows(session, resolved);
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    const ine = await candidatesOf(session, resolved.candidates[CANDIDATE_SOURCE.INE]);
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    return { candidates: ine, eligible };
  });
}

const specFor = (resolved: UnmappedResolved, source: CandidateSource): CandidateSourceSpec => resolved.candidates[source];

/** Read-only: one candidate's geometry in WGS84. A candidate that does not exist is a not-found error. */
export function readLocalidadCandidateGeometry(params: LocalidadesCandidateGeometryParams, deps: RunDeps): Promise<Geometry> {
  return withRunSession(params.config, deps, async (session) => {
    const resolved = await resolveUnmappedLayouts(session, readParamsOf(params), CANDIDATE_RESOLVE);
    const result = await session.query(buildCandidateGeometrySql(specFor(resolved, params.source)), [params.id]);
    const geojson = result.rows[0]?.geojson;
    if (geojson === null || geojson === undefined) throw new MapFeatureNotFoundError(NOT_FOUND_MESSAGE);
    return geojson as Geometry;
  });
}
