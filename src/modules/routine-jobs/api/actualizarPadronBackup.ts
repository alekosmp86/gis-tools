import { createFileDownload } from "./downloadFile";

const GZIP_CONTENT_TYPE = "application/gzip";

export const downloadActualizarPadronBackup = createFileDownload({
  contentType: GZIP_CONTENT_TYPE,
  extension: ".sql.gz",
  missingTokenMessage: "Falta el identificador del respaldo.",
  notFoundMessage: "No existe un respaldo con ese identificador.",
});
