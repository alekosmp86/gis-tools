"use client";

import React from "react";
import { FileChooserDropzone } from "@/ui-kit/components/FileChooserDropzone";
import { FILE_KINDS, FILE_NAME_FORMAT_HINTS } from "../client";

interface AvanceFileDropzoneProps {
  onFilesChosen: (files: ReadonlyArray<File>) => void;
}

const CSV_ACCEPT = ".csv";

export const AvanceFileDropzone: React.FC<AvanceFileDropzoneProps> = ({ onFilesChosen }) => (
  <FileChooserDropzone
    accept={CSV_ACCEPT}
    multiple
    title="Arrastre y suelte las dos planillas CSV aquí"
    subtitle="o haga clic para seleccionar ambos archivos desde su equipo; cada uno se reconoce por su nombre"
    formatBadges={FILE_KINDS.map((kind) => FILE_NAME_FORMAT_HINTS[kind])}
    onFilesChosen={onFilesChosen}
  />
);
