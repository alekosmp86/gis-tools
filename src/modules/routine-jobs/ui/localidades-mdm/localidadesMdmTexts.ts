import { LOCALIDADES_MDM_TABLE_ROLE, type LocalidadesMdmTableRole } from "../../jobs/localidades-mdm/constants";

export const LOCALIDADES_TITLES = {
  connection: "Conexión",
  files: "Archivos",
  tables: "Tablas",
  review: "Revisar",
  result: "Resultado",
} as const;

export const LOCALIDADES_ROLE_TITLES: Record<LocalidadesMdmTableRole, string> = {
  [LOCALIDADES_MDM_TABLE_ROLE.STAGING]: "Localidades MDM (staging)",
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: "Localidades MDM (final)",
  [LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO]: "Localidades sin mapeo",
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_OFICIAL]: "Vista con geometría oficial",
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_NO_OFICIAL]: "Vista con geometría no oficial",
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: "Unidades territoriales (INE)",
  [LOCALIDADES_MDM_TABLE_ROLE.CORREO]: "Localidades Correo",
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_UNIFICADA]: "Vista unificada (solo para el refresco)",
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL]: "Vista completa (solo para el refresco)",
};

export const LOCALIDADES_STAGE_LABEL = "Etapa";
export const LOCALIDADES_STAGE_CATALOG_LABEL = "Catálogo y asignación (etapa 1)";
export const LOCALIDADES_STAGE_UNMAPPED_LABEL = "Sin mapeo (etapa 2)";
export const LOCALIDADES_STAGE_EXPLANATION =
  "La etapa 1 lleva los archivos del equipo MDM a la tabla de staging y a la tabla final de localidades. Después, refresque las vistas de geometría en la base y corra la etapa 2, que mantiene la tabla de localidades sin mapeo. La etapa 2 no pide archivos.";

export const LOCALIDADES_FILES_ORIGIN =
  "Los archivos los envía el equipo MDM de Antel en cada versión: LocalityCatalog-vX.Y (catálogo) y LocalityMapping-vX.Y (asignación de códigos por sistema). Acepta .xls y .xlsx.";
export const LOCALIDADES_CATALOG_DROPZONE_TITLE = "Catálogo de localidades (LocalityCatalog)";
export const LOCALIDADES_MAPPING_DROPZONE_TITLE = "Asignación de códigos (LocalityMapping)";
export const LOCALIDADES_DROPZONE_SUBTITLE = "Arrastre el archivo aquí o haga clic para elegirlo";
export const LOCALIDADES_FORMAT_BADGES = [".xls", ".xlsx"];
export const LOCALIDADES_CATALOG_HEADERS_HINT = "Columnas esperadas: code, name, isoCode.";
export const LOCALIDADES_MAPPING_HEADERS_HINT = "Columnas esperadas: code, system, systemCode.";
export const LOCALIDADES_FILE_TYPE_MESSAGE = "El archivo debe ser una hoja de cálculo .xls o .xlsx.";
export const LOCALIDADES_READ_FAILED_MESSAGE = "No se pudo leer el archivo. Verifique que no esté abierto ni dañado.";
export const LOCALIDADES_EMPTY_FILE_MESSAGE = "El archivo no tiene filas de datos.";
export const LOCALIDADES_FILES_MISSING_MESSAGE = "Elija los dos archivos: el catálogo y la asignación.";

export const LOCALIDADES_TABLES_NOTE =
  "Staging se reemplaza por completo con los archivos. Final recibe las localidades nuevas y actualiza las cambiadas; nunca borra filas.";
export const LOCALIDADES_UNMAPPED_TABLES_NOTE =
  "Sin mapeo recibe las localidades nuevas y completa las geometrías que faltan. Nunca borra filas ni cambia una geometría existente.";
export const LOCALIDADES_UNMAPPED_VIEWS_NOTE =
  "Las vistas se leen para clasificar; no se escriben. Las dos vistas de geometría deben estar refrescadas antes de la etapa.";
export const LOCALIDADES_REFRESH_ONLY_NOTE = "Solo se usa para el texto del siguiente paso (REFRESH); la herramienta no la escribe.";

export const LOCALIDADES_DESTRUCTIVE_WARNING =
  "La carga real reemplaza la tabla de staging con DELETE y la vuelve a llenar, e inserta y actualiza la tabla final, en una sola transacción. Antes de escribir se genera un respaldo para revertir. Ninguna fila de la tabla final se borra.";
export const LOCALIDADES_UNMAPPED_DESTRUCTIVE_WARNING =
  "La carga real inserta en la tabla sin mapeo las localidades nuevas y completa geometrías que faltan, en una sola transacción. Antes de escribir se genera un respaldo para revertir. Ninguna fila se borra, ninguna geometría existente se cambia y los códigos de localidad_codigo_cnv no se eligen.";
export const LOCALIDADES_CONFIRM_LABEL =
  "Entiendo que el staging se reemplaza y que la tabla final recibe las localidades nuevas y los cambios.";
export const LOCALIDADES_UNMAPPED_CONFIRM_LABEL =
  "Entiendo que la tabla sin mapeo recibe las localidades nuevas y las geometrías que faltan.";
export const LOCALIDADES_ANALYSIS_HINT = "El análisis no modifica la base de datos: corre en una transacción de solo lectura.";
export const LOCALIDADES_LOAD_HINT =
  "Analizar es opcional. Cargar ahora se habilita con la contraseña escrita de nuevo y la confirmación marcada; la carga revisa los archivos y la tabla antes de escribir y se detiene si hay bloqueos.";
export const LOCALIDADES_UNMAPPED_LOAD_HINT =
  "Analizar es opcional. Cargar ahora se habilita con la contraseña escrita de nuevo y la confirmación marcada; la carga revisa las tablas antes de escribir y se detiene si hay bloqueos.";
export const LOCALIDADES_BUSY_NOTE = "Hay una carga de localidades MDM en curso. Espere a que termine para iniciar otra.";

export const LOCALIDADES_DRY_RUN_BANNER = "Análisis: no se modificó ninguna tabla.";
export const LOCALIDADES_DONE_BANNER = "Carga confirmada: el staging y la tabla final de localidades MDM fueron actualizados.";
export const LOCALIDADES_UNMAPPED_DONE_BANNER = "Carga confirmada: la tabla sin mapeo de localidades MDM fue actualizada.";
export const LOCALIDADES_UNKNOWN_BANNER =
  "No se pudo confirmar el COMMIT: verifique la tabla final de localidades MDM antes de reintentar.";
export const LOCALIDADES_UNMAPPED_UNKNOWN_BANNER =
  "No se pudo confirmar el COMMIT: verifique la tabla sin mapeo de localidades MDM antes de reintentar.";
export const LOCALIDADES_NEXT_STEP_TEXT =
  "Refresque las vistas de geometría en la base de datos (o pida a su DBA) en este orden. La herramienta no ejecuta REFRESH. Después corra la etapa Sin mapeo.";
export const LOCALIDADES_UNMAPPED_NEXT_STEP_TEXT =
  "Refresque en la base de datos (o pida a su DBA) en este orden: primero la vista unificada y después la vista completa. La herramienta no ejecuta REFRESH.";
export const LOCALIDADES_BACKUP_INSTRUCTIONS = [
  "Para revertir, descomprima el .gz y ejecute el .sql completo contra la base, con psql o con pgAdmin / cualquier cliente SQL.",
  "El respaldo del staging vacía y vuelve a insertar sus filas anteriores. El de la tabla final borra las localidades nuevas que esta carga insertó y restaura los valores anteriores de las cambiadas.",
  "El servidor guarda una copia temporal durante 7 días. Si se reinicia, los enlaces de descarga dejan de funcionar: descargue el respaldo antes.",
];
export const LOCALIDADES_UNMAPPED_BACKUP_INSTRUCTIONS = [
  "Para revertir, descomprima el .gz y ejecute el .sql completo contra la base, con psql o con pgAdmin / cualquier cliente SQL.",
  "El respaldo borra las localidades que esta carga insertó en la tabla sin mapeo y restaura la geometría y la fuente que completó en las demás filas. Las filas que ya existían no se modifican de otra forma.",
  "El servidor guarda una copia temporal durante 7 días. Si se reinicia, los enlaces de descarga dejan de funcionar: descargue el respaldo antes.",
];

export const LOCALIDADES_IDLE_HINT = "Todavía no hay una ejecución. Complete los pasos anteriores y pulse Analizar sin cargar.";
export const LOCALIDADES_NO_REPORT_MESSAGE = "La ejecución terminó, pero el servidor no envió el informe.";
export const LOCALIDADES_FAILED_FALLBACK = "La carga de localidades MDM terminó con un error.";
export const LOCALIDADES_UNKNOWN_TITLE = "No se pudo confirmar el resultado de la carga de localidades MDM.";
export const LOCALIDADES_UNKNOWN_ADVICE = "Hay que verificar la tabla final de localidades MDM antes de volver a cargar.";
export const LOCALIDADES_CSV_BUTTON_LABEL = "Descargar análisis (CSV)";
export const LOCALIDADES_UNMAPPED_CSV_BUTTON_LABEL = "Descargar análisis sin mapeo (CSV)";
export const LOCALIDADES_NEEDS_CODE_NOTE =
  "Estas filas no tienen geometría ni localidad_codigo_cnv: alguien tiene que elegir el código a mano en la tabla sin mapeo.";
