"use client";

import React from "react";
import { FileChooserDropzone } from "@/ui-kit/components/FileChooserDropzone";
import { SHP_ACCEPT } from "./shpUiConstants";

interface ShpFileDropzoneProps {
  onFileChosen: (file: File) => void;
}

const NAME_FORMAT_BADGES = ["NRUruguay_aaaammdd.shp", "WCDMAUruguay_aaaammdd.shp", "NBIoTUruguay_aaaammdd.shp", "LTEUruguay_aaaammdd.shp"];

export const ShpFileDropzone: React.FC<ShpFileDropzoneProps> = ({ onFileChosen }) => (
  <FileChooserDropzone
    accept={SHP_ACCEPT}
    title="Arrastre y suelte el archivo SHP aquí"
    subtitle="o haga clic para seleccionarlo desde su equipo"
    formatBadges={NAME_FORMAT_BADGES}
    onFilesChosen={([file]) => {
      if (file) onFileChosen(file);
    }}
  />
);
