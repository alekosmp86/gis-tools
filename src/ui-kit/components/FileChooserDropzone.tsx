"use client";

import React, { useRef, useState } from "react";
import { FileDropzone } from "./FileDropzone";
import styles from "./FileDropzone.module.css";

export interface FileChooserDropzoneProps {
  accept: string;
  multiple?: boolean;
  title?: string;
  subtitle?: string;
  formatBadges?: string[];
  onFilesChosen: (files: File[]) => void;
}

/** A dropzone that also opens the native picker. Without `multiple` only the first file is passed on. */
export const FileChooserDropzone: React.FC<FileChooserDropzoneProps> = ({
  accept,
  multiple = false,
  title,
  subtitle,
  formatBadges,
  onFilesChosen,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const chosenOf = (list: FileList | null | undefined): File[] => {
    const files = Array.from(list ?? []);
    return multiple ? files : files.slice(0, 1);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(true);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    onFilesChosen(chosenOf(event.dataTransfer.files));
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = chosenOf(event.target.files);
    event.target.value = "";
    onFilesChosen(files);
  };

  return (
    <>
      <FileDropzone
        isDragOver={isDragOver}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        title={title}
        subtitle={subtitle}
        formatBadges={formatBadges}
      />
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept={accept}
        className={styles.hiddenInput}
        onChange={handleInputChange}
        tabIndex={-1}
        aria-hidden="true"
      />
    </>
  );
};
