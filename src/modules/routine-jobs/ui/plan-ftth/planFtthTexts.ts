export const PLAN_FTTH_TITLES = {
  connection: "Conexión",
  file: "Archivo",
  review: "Revisar",
  run: "Ejecución",
  result: "Informe",
} as const;

export const PLAN_FTTH_MESSAGES = {
  file: "Elija un archivo KML.",
  year: "El año del plan debe tener cuatro dígitos.",
  schema: "Indique el esquema de la tabla.",
  readFailed: "No se pudo leer el archivo KML. Intente de nuevo.",
  kmlType: "El archivo debe ser un KML (.kml).",
  kmlSize: "El archivo KML supera el tamaño máximo de 5 MB.",
} as const;

export const PLAN_FTTH_DROPZONE_TITLE = "Arrastre y suelte su archivo KML aquí";
export const PLAN_FTTH_DROPZONE_SUBTITLE = "o haga clic para seleccionar un archivo desde su equipo";
export const PLAN_FTTH_FORMAT_BADGES = [".kml", "máximo 5 MB"];
export const PLAN_FTTH_FILE_HINT =
  "Cada placemark se llama edificio|cable|cd_zona. Los edificios que empiezan con RGN se cargan con el prefijo RNG.";
export const PLAN_FTTH_YEAR_LABEL = "Año del plan";
export const PLAN_FTTH_YEAR_PLACEHOLDER = "Seleccione un año";
export const PLAN_FTTH_SCHEMA_LABEL = "Esquema (Schema)";
export const PLAN_FTTH_SCHEMA_PLACEHOLDER = "Seleccione un esquema";
export const PLAN_FTTH_TABLE_HINT = "Tabla de destino";
export const PLAN_FTTH_YEAR_FROM_NAME_HINT = "El año se toma del nombre del archivo; puede cambiarlo.";

export const PLAN_FTTH_DESTRUCTIVE_WARNING =
  "La carga real vacía la tabla del año con DELETE y la vuelve a llenar con los placemarks del KML, en una sola transacción. Si la tabla no existe, se crea. Antes de escribir se genera un respaldo para revertir.";
export const PLAN_FTTH_CONFIRM_LABEL = "Entiendo que la tabla del año se vacía y se vuelve a llenar con los placemarks del KML.";
export const PLAN_FTTH_ANALYSIS_HINT =
  "El análisis no deja cambios: hace todo el trabajo dentro de una transacción que se deshace.";
export const PLAN_FTTH_LOAD_HINT =
  "Analizar es opcional. Cargar ahora se habilita con la contraseña escrita de nuevo y la confirmación marcada; la carga revisa el KML antes de escribir y se detiene si hay bloqueos.";
export const PLAN_FTTH_BUSY_NOTE = "Hay una carga del plan FTTH en curso. Espere a que termine para iniciar otra.";

export const PLAN_FTTH_IDLE_HINT = "Todavía no hay una ejecución. Complete los pasos anteriores y pulse Analizar sin cargar.";
export const PLAN_FTTH_OPEN_REPORT_LABEL = "Ver informe";
export const PLAN_FTTH_NO_REPORT_MESSAGE = "La ejecución terminó, pero el servidor no envió el informe.";
export const PLAN_FTTH_FAILED_FALLBACK = "La carga del plan FTTH terminó con un error.";
export const PLAN_FTTH_UNKNOWN_TITLE = "No se pudo confirmar el resultado de la carga del plan FTTH.";
export const PLAN_FTTH_UNKNOWN_ADVICE = "Hay que verificar la tabla del plan FTTH antes de volver a cargar.";
export const PLAN_FTTH_RUN_ACTIVE_HINT = "La ejecución sigue en curso. El informe aparece cuando termine.";

export const PLAN_FTTH_DRY_RUN_BANNER = "Análisis: no se modificó ninguna tabla.";
export const PLAN_FTTH_DONE_BANNER = "Carga confirmada: la tabla del plan FTTH fue reemplazada.";
export const PLAN_FTTH_UNKNOWN_BANNER =
  "No se pudo confirmar el COMMIT: verifique la tabla del plan FTTH antes de reintentar.";
export const PLAN_FTTH_PLACEMARKS_TITLE = "Placemarks del KML";
export const PLAN_FTTH_BLOCKERS_TITLE = "Bloqueos para la carga";
export const PLAN_FTTH_KML_TITLE = "Exportación KML";
export const PLAN_FTTH_KML_HINT =
  "Archivo con las filas de este año cargadas en la tabla, en WGS 84. Se guarda 7 días en el servidor; si el servidor se reinicia, el enlace deja de funcionar, así que descárguelo antes.";
export const PLAN_FTTH_KML_BUTTON_LABEL = "Descargar KML";
export const PLAN_FTTH_KML_DOWNLOAD_FAILED_MESSAGE = "No se pudo descargar el KML. Intente de nuevo con el botón Descargar KML.";
export const PLAN_FTTH_BACKUP_INSTRUCTIONS = [
  "Para revertir, descomprima el .gz y ejecute el .sql completo contra la base, con psql o con pgAdmin / cualquier cliente SQL. Vacía la tabla y vuelve a insertar las filas que tenía antes de esta carga.",
  "El servidor guarda una copia temporal durante 7 días.",
  "Si el servidor se reinicia, los enlaces de descarga dejan de funcionar: descargue el respaldo antes.",
];
