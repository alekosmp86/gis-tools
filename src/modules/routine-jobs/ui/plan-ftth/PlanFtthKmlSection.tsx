"use client";

import React, { useState } from "react";
import { Download } from "lucide-react";
import { AlertMessage } from "@/ui-kit/components/AlertMessage";
import { Button } from "@/ui-kit/components/ui/Button";
import { AlertType, ButtonVariant } from "@/ui-kit/types/ui";
import type { PlanFtthKmlExport } from "../../jobs/plan-ftth/types";
import { ReportDownloadActions } from "../shared/ReportDownloadButton";
import { SectionTitle } from "../shared/ReportParts";
import sharedStyles from "../shared/ReportShared.module.css";
import { downloadPlanFtthKml } from "./planFtthKmlDownload";
import {
  PLAN_FTTH_KML_BUTTON_LABEL,
  PLAN_FTTH_KML_DOWNLOAD_FAILED_MESSAGE,
  PLAN_FTTH_KML_HINT,
  PLAN_FTTH_KML_TITLE,
} from "./planFtthTexts";

const ICON_SIZE = 15;

export interface PlanFtthKmlSectionProps {
  kmlExport: PlanFtthKmlExport;
}

export const PlanFtthKmlSection: React.FC<PlanFtthKmlSectionProps> = ({ kmlExport }) => {
  const [failed, setFailed] = useState(false);
  const { token, fileName, placemarks } = kmlExport;

  const handleDownload = (): void => {
    void downloadPlanFtthKml(token, fileName).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };

  return (
    <section className={sharedStyles.section}>
      <SectionTitle>{PLAN_FTTH_KML_TITLE}</SectionTitle>
      <p className={sharedStyles.hint}>{`${fileName} (${placemarks} placemarks)`}</p>
      <p className={sharedStyles.hint}>{PLAN_FTTH_KML_HINT}</p>
      {failed && <AlertMessage type={AlertType.ERROR} text={PLAN_FTTH_KML_DOWNLOAD_FAILED_MESSAGE} />}
      <ReportDownloadActions>
        <Button variant={ButtonVariant.SECONDARY} onClick={handleDownload}>
          <Download size={ICON_SIZE} />
          <span>{PLAN_FTTH_KML_BUTTON_LABEL}</span>
        </Button>
      </ReportDownloadActions>
    </section>
  );
};
