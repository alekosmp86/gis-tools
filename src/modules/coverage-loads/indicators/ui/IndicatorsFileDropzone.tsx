"use client";

import React from "react";
import { FileChooserDropzone } from "@/ui-kit/components/FileChooserDropzone";
import { FILE_NAME_FORMAT_HINT } from "../client";

interface IndicatorsFileDropzoneProps {
  onFilesChosen: (files: ReadonlyArray<File>) => void;
}

const CSV_ACCEPT = ".csv";

export const IndicatorsFileDropzone: React.FC<IndicatorsFileDropzoneProps> = ({ onFilesChosen }) => (
  <FileChooserDropzone
    accept={CSV_ACCEPT}
    multiple
    title="Arrastre y suelte los archivos CSV aquí"
    subtitle="o haga clic para seleccionar uno o varios archivos desde su equipo"
    formatBadges={[FILE_NAME_FORMAT_HINT]}
    onFilesChosen={onFilesChosen}
  />
);
