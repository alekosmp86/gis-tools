import {
  CANDIDATE_SOURCE,
  LOCALIDADES_MDM_TABLE_ROLE,
  type CandidateSource,
  type LocalidadesMdmTableRole,
} from "../../jobs/localidades-mdm/constants";

export const LOCALIDADES_TITLES = {
  files: "Archivos",
  tables: "Tablas",
  review: "Revisar",
  result: "Resultado",
} as const;

export const LOCALIDADES_ROLE_TITLES: Record<LocalidadesMdmTableRole, string> = {
  [LOCALIDADES_MDM_TABLE_ROLE.STAGING]: "Localidades MDM (staging)",
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: "Localidades MDM (final, con sus formas)",
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: "Unidades territoriales (INE)",
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL]: "Vista final (solo para el refresco)",
};

export const LOCALIDADES_STAGE_CATALOG_LABEL = "Catálogo y asignación (etapa 1)";
export const LOCALIDADES_STAGE_UNMAPPED_LABEL = "Geometrías (etapa 2)";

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
export const LOCALIDADES_REFRESH_ONLY_NOTE = "Solo se usa para el texto del siguiente paso (REFRESH); la herramienta no la escribe.";

export const LOCALIDADES_DESTRUCTIVE_WARNING =
  "La carga real reemplaza la tabla de staging con DELETE y la vuelve a llenar, e inserta y actualiza la tabla final, en una sola transacción. Antes de escribir se genera un respaldo para revertir. Ninguna fila de la tabla final se borra.";
export const LOCALIDADES_UNMAPPED_DESTRUCTIVE_WARNING =
  "La carga real actualiza las columnas de forma de la tabla de localidades MDM en una sola transacción. Antes de escribir se prepara una copia de esas filas; el respaldo para revertir se genera antes del COMMIT. Ninguna fila se crea ni se borra. Una geometría existente solo cambia por una fuente oficial que la reemplaza o por una fuente automática que cambió; las elecciones manuales solo cambian por una oficial, y los códigos ya cargados no cambian.";
export const LOCALIDADES_CONFIRM_LABEL =
  "Entiendo que el staging se reemplaza y que la tabla final recibe las localidades nuevas y los cambios.";
export const LOCALIDADES_UNMAPPED_CONFIRM_LABEL =
  "Entiendo que las columnas de forma de la tabla de localidades MDM se actualizan y que no se crean filas.";
export const LOCALIDADES_ANALYSIS_HINT = "El análisis no modifica la base de datos: corre en una transacción de solo lectura.";
export const LOCALIDADES_LOAD_HINT =
  "Analizar es opcional. Cargar ahora se habilita con la contraseña escrita de nuevo y la confirmación marcada; la carga revisa los archivos y la tabla antes de escribir y se detiene si hay bloqueos.";
export const LOCALIDADES_UNMAPPED_LOAD_HINT =
  "Analizar es opcional. Cargar ahora se habilita con la contraseña escrita de nuevo y la confirmación marcada; la carga revisa las tablas antes de escribir y se detiene si hay bloqueos.";
export const LOCALIDADES_BUSY_NOTE = "Hay una carga de localidades MDM en curso. Espere a que termine para iniciar otra.";

export const LOCALIDADES_DRY_RUN_BANNER = "Análisis: no se modificó ninguna tabla.";
export const LOCALIDADES_DONE_BANNER = "Carga confirmada: el staging y la tabla final de localidades MDM fueron actualizados.";
export const LOCALIDADES_UNMAPPED_DONE_BANNER = "Carga confirmada: las formas de las localidades MDM fueron actualizadas.";
export const LOCALIDADES_UNKNOWN_BANNER =
  "No se pudo confirmar el COMMIT: verifique la tabla final de localidades MDM antes de reintentar.";
export const LOCALIDADES_UNMAPPED_UNKNOWN_BANNER =
  "No se pudo confirmar el COMMIT: verifique la tabla final de localidades MDM antes de reintentar.";
export const LOCALIDADES_NEXT_STEP_TEXT =
  "Siguiente paso sugerido: refresque la vista final en la base de datos (o pida a su DBA). La herramienta no ejecuta REFRESH.";
export const LOCALIDADES_BACKUP_INSTRUCTIONS = [
  "Para revertir, descomprima el .gz y ejecute el .sql completo contra la base, con psql o con pgAdmin / cualquier cliente SQL.",
  "El respaldo del staging vacía y vuelve a insertar sus filas anteriores. El de la tabla final borra las localidades nuevas que esta carga insertó y restaura los valores anteriores de las cambiadas.",
  "El servidor guarda una copia temporal durante 7 días. Si se reinicia, los enlaces de descarga dejan de funcionar: descargue el respaldo antes.",
];
export const LOCALIDADES_UNMAPPED_BACKUP_INSTRUCTIONS = [
  "Para revertir, descomprima el .gz y ejecute el .sql completo contra la base, con psql o con pgAdmin / cualquier cliente SQL.",
  "El respaldo restaura las columnas de forma anteriores de las filas que la carga cambió, completó o eligió, solo si esas filas siguen como la carga las dejó. Una fila cambiada después de la carga no se toca.",
  "El servidor guarda una copia temporal durante 7 días. Si se reinicia, los enlaces de descarga dejan de funcionar: descargue el respaldo antes.",
];

export const LOCALIDADES_IDLE_HINT = "Todavía no hay una ejecución. Complete los pasos anteriores y pulse Analizar sin cargar.";
export const LOCALIDADES_NO_REPORT_MESSAGE = "La ejecución terminó, pero el servidor no envió el informe.";
export const LOCALIDADES_FAILED_FALLBACK = "La carga de localidades MDM terminó con un error.";
export const LOCALIDADES_UNKNOWN_TITLE = "No se pudo confirmar el resultado de la carga de localidades MDM.";
export const LOCALIDADES_UNKNOWN_ADVICE = "Hay que verificar la tabla final de localidades MDM antes de volver a cargar.";
export const LOCALIDADES_CSV_BUTTON_LABEL = "Descargar análisis (CSV)";
export const LOCALIDADES_UNMAPPED_CSV_BUTTON_LABEL = "Descargar análisis de formas (CSV)";
export const LOCALIDADES_NEEDS_CODE_NOTE =
  "Estas filas no tienen geometría ni código: elíjalas en el paso Revisar antes de cargar, o quedan sin geometría.";

export const LOCALIDADES_CHOICES_TITLE = "Elegir la geometría de las localidades sin geometría";
export const LOCALIDADES_CHOICES_HINT =
  "Elija para cada localidad la geometría de una unidad territorial (INE). Nada viene preseleccionado: una localidad puede quedar sin elegir. Se muestran las unidades del mismo departamento que la localidad (sus dos primeras letras); para ver todas, marque la casilla. Las que contienen el nombre de la localidad (por palabras completas) se marcan como Sugeridas y van primeras, luego las del mismo departamento y después el resto, cada grupo por orden alfabético. Ninguna queda elegida sola.";
export const LOCALIDADES_CHOICES_CONNECTION_NOTE =
  "Escriba la contraseña de la conexión en el paso Conexión para ver las localidades que pueden recibir una geometría. Sin ella no se leen ni las localidades ni los lugares.";
export const LOCALIDADES_CHOICES_NONE = "No hay localidades sin geometría: no hay nada que elegir.";
export const LOCALIDADES_CHOICES_LOADING = "Buscando geometrías candidatas…";
export const LOCALIDADES_CHOICES_RETRY = "Reintentar";
export const LOCALIDADES_CHOICES_LIST_LABEL = "Lista de localidades sin geometría";
export const LOCALIDADES_CHOICES_ALL_DEPARTMENTS = "Mostrar unidades de todos los departamentos";
export const LOCALIDADES_CHOICE_EMPTY_DEPARTMENT =
  "Sin unidades en este departamento; marque «Mostrar unidades de todos los departamentos».";
export const LOCALIDADES_CHOICES_FAILED = "No se pudieron cargar las localidades para elegir la geometría.";
export const LOCALIDADES_CHOICE_PLACEHOLDER = "Elija una geometría";
export const LOCALIDADES_CHOICE_SUGGESTED_TAG = "Sugerida";
export const LOCALIDADES_CHOICE_CLEAR_LABEL = "Quitar la elección";
export const LOCALIDADES_CHOICE_MAP_LABEL = "Ver la forma en el mapa";
export const LOCALIDADES_CHOICE_MAP_EMPTY = "La localidad elegida no tiene forma para mostrar.";
export const LOCALIDADES_APPLIED_TITLE = "Elecciones aplicadas";
export const LOCALIDADES_APPLIED_KPI = "Elecciones aplicadas";
export const LOCALIDADES_SOURCE_LABEL: Record<CandidateSource, string> = {
  [CANDIDATE_SOURCE.INE]: "INE",
};

export const LOCALIDADES_SHAPE_SECTION_TITLE = "Formas desde un archivo (opcional)";
export const LOCALIDADES_SHAPE_HINT =
  "Opcional: sirve para completar las localidades sin geometría o para actualizar formas no oficiales. Las formas oficiales no se tocan. Nada es obligatorio.";
export const LOCALIDADES_SHAPE_FILES_HINT =
  "Elija el .zip del shapefile, o el .shp, el .dbf y el .prj juntos. Máximo 5000 formas y 8 MB.";
export const LOCALIDADES_SHAPE_DROP_TITLE = "Arrastre y suelte su archivo Shapefile aquí";
export const LOCALIDADES_SHAPE_DROP_SUBTITLE = "o haga clic para seleccionar un archivo desde su equipo";
export const LOCALIDADES_SHAPE_MISSING_MESSAGE = "Elija el .zip del shapefile, o los archivos .shp, .dbf y .prj juntos.";
export const LOCALIDADES_SHAPE_SRID_MESSAGE =
  "No se pudo determinar el SRID del archivo de forma: el .prj no tiene un código EPSG conocido.";
export const LOCALIDADES_SHAPE_CODE_LABEL = "Código MDM (opcional)";
export const LOCALIDADES_SHAPE_NAME_LABEL = "Nombre (opcional)";
export const LOCALIDADES_SHAPE_PREFIX_LABEL = "Prefijo de departamento (2 letras)";
export const LOCALIDADES_SHAPE_ATTRIBUTES_HINT =
  "Código: coincidencia exacta con el código MDM. Prefijo: sus dos primeras letras deben coincidir con las de la localidad (por ejemplo codloc_cor). Nombre: se compara con el nombre de la localidad. Si el archivo trae estos campos, se preseleccionan; puede cambiarlos o quitarlos.";
export const LOCALIDADES_SHAPE_SOURCE_LABEL = "Nombre de la fuente (se guarda en fuente)";
export const LOCALIDADES_SHAPE_CLEAR_LABEL = "Quitar archivo";
export const LOCALIDADES_SHAPE_DROPPED_NOTE = (count: number): string => `${count} registros sin geometría omitidos`;
export const LOCALIDADES_SHAPE_FILLS_LABEL = "Aceptar las de relleno";
export const LOCALIDADES_SHAPE_LABEL_REQUIRED = "Escriba el nombre de la fuente para cargar las formas del archivo.";
export const LOCALIDADES_SHAPE_NEEDS_ANALYSIS = "Analice primero: las formas de relleno se proponen según el análisis.";
export const LOCALIDADES_SHAPE_EMPTY_MATCHES = "Ninguna forma del archivo coincide con una localidad.";
export const LOCALIDADES_NULL_GEOMETRY_NOTE =
  "Las localidades sin geometría se mantienen con geometría nula en la vista final, como antes.";

export const LOCALIDADES_SHAPE_READING = "Leyendo el archivo de forma…";
export const LOCALIDADES_SHAPE_GROUP_TITLE = {
  fill: "Rellenos: la localidad no tiene forma (marcados por defecto)",
  update: "Actualizaciones de una forma no oficial (sin marcar por defecto)",
  official: "Oficiales: se ignoran",
  unmatched: "Sin localidad: se ignoran",
  ambiguous: "Ambiguas o repetidas: se ignoran",
} as const;
export const LOCALIDADES_SHAPE_CLASH_NOTE = "la carga ya escribe esta localidad: se ignora";
export const LOCALIDADES_SHAPE_UNUSABLE_NOTE = "geometría no usable";

export const LOCALIDADES_STAGES_TITLE = "Etapas";
export const LOCALIDADES_STAGES_HINT = "Conectado. Abra una etapa; cada una conserva sus datos al volver a esta lista.";
export const LOCALIDADES_STAGE_CATALOG_DESCRIPTION =
  "Lleva los archivos del equipo MDM a la tabla de staging y al catálogo de localidades.";
export const LOCALIDADES_STAGE_UNMAPPED_DESCRIPTION =
  "Escribe la forma de cada localidad: la oficial o la que se elige, y un archivo de forma opcional.";
export const LOCALIDADES_OPEN_STAGE_LABEL = "Abrir etapa";
export const LOCALIDADES_BACK_TO_STAGES_LABEL = "Volver a las etapas";
export const LOCALIDADES_BACK_BLOCKED_NOTE = "Hay una carga en curso: espere a que termine para volver a la lista de etapas.";
export const LOCALIDADES_CHANGE_CONNECTION_LABEL = "Cambiar conexión";
export const LOCALIDADES_CONNECTED_TO = (host: string, port: string, database: string, user: string): string =>
  `Conectado a ${host}:${port} · ${database} como ${user}`;
export const LOCALIDADES_RUN_IN_PROGRESS_NOTE = "Hay una carga en curso en la etapa";
export const LOCALIDADES_CONNECTION_TITLE = "Conexión";
export const LOCALIDADES_CONNECTION_DESCRIPTION =
  "Conecte una vez: las etapas usan esta conexión. La contraseña queda solo en la memoria de esta sesión.";
export const LOCALIDADES_CONTINUE_LABEL = "Continuar a las etapas";
export const LOCALIDADES_SHAPE_LABEL_PLACEHOLDER = "CORREO";
