"use client";

import React from "react";
import { FileChooserDropzone } from "@/ui-kit/components/FileChooserDropzone";
import { PLAN_FTTH_DROPZONE_SUBTITLE, PLAN_FTTH_DROPZONE_TITLE, PLAN_FTTH_FORMAT_BADGES } from "../planFtthTexts";

const KML_ACCEPT = ".kml";

export interface PlanFtthFileDropzoneProps {
  onFileChosen: (file: File) => void;
}

export const PlanFtthFileDropzone: React.FC<PlanFtthFileDropzoneProps> = ({ onFileChosen }) => (
  <FileChooserDropzone
    accept={KML_ACCEPT}
    title={PLAN_FTTH_DROPZONE_TITLE}
    subtitle={PLAN_FTTH_DROPZONE_SUBTITLE}
    formatBadges={PLAN_FTTH_FORMAT_BADGES}
    onFilesChosen={([file]) => {
      if (file) onFileChosen(file);
    }}
  />
);
