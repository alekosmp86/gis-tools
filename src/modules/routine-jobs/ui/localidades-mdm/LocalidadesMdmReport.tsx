"use client";

import React from "react";
import { LOCALIDADES_MDM_STAGE } from "../../jobs/localidades-mdm/constants";
import type { LocalidadesMdmResult } from "../../jobs/localidades-mdm/types";
import { LocalidadesMdmCatalogReport } from "./LocalidadesMdmCatalogReport";
import { LocalidadesMdmUnmappedReport } from "./LocalidadesMdmUnmappedReport";

export interface LocalidadesMdmReportProps {
  result: LocalidadesMdmResult;
}

export const LocalidadesMdmReport: React.FC<LocalidadesMdmReportProps> = ({ result }) =>
  result.stage === LOCALIDADES_MDM_STAGE.CATALOG ? (
    <LocalidadesMdmCatalogReport result={result} />
  ) : (
    <LocalidadesMdmUnmappedReport result={result} />
  );
