import type { RunDeps, RunProgress } from "../../cargar-padrones/types";
import { LOCALIDADES_MDM_STAGE } from "../constants";
import type { LocalidadesMdmParams, LocalidadesMdmResult } from "../types";
import { runCatalogLocalidadesMdm } from "./runLocalidadesMdm";
import { runUnmappedLocalidadesMdm } from "./runUnmappedLocalidadesMdm";

export function runLocalidadesMdm(
  params: LocalidadesMdmParams,
  deps: RunDeps,
  onProgress?: (progress: RunProgress) => void
): Promise<LocalidadesMdmResult> {
  return params.stage === LOCALIDADES_MDM_STAGE.CATALOG
    ? runCatalogLocalidadesMdm(params, deps, onProgress)
    : runUnmappedLocalidadesMdm(params, deps, onProgress);
}
