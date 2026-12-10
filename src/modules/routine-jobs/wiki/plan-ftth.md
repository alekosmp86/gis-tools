---
title: "Carga Plan FTTH (KML)"
order: 10
group: "Otros trabajos"
---

# Carga Plan FTTH (KML)

Este trabajo carga el **plan FTTH** desde un archivo **KML** en la tabla del año, `<esquema>.planftth<año>` (por ejemplo `public.planftth2026`). Tiene su propia tarjeta en la lista de trabajos y su propio asistente.

## Qué espera del KML

- Cada **placemark** es un polígono (`Polygon` con un anillo exterior cerrado; los agujeros se admiten). Otras geometrías se informan como bloqueo.
- El **nombre** del placemark tiene tres partes no vacías separadas por `|`: `edificio|cable|cd_zona`. Por ejemplo `RGN1234|A|ZONA-07`.
- La **descripción** se guarda como fuente de la geometría (`fuente_geom`), en mayúsculas. Puede quedar vacía.
- Las coordenadas van en WGS 84 (lon, lat). Se guardan en EPSG:31981.
- El archivo debe ser `.kml` y pesar hasta 5 MB.

Los textos tienen límite de largo: `conca` 30, `edificio` 10, `cable` 3, `cd_zona` 20, `plan` 10 y `fuente_geom` 100 caracteres. Si un valor supera su límite, es un bloqueo.

## Corrección RGN a RNG

Los edificios que empiezan con **RGN** se cargan con el prefijo **RNG**, y el nombre completo (`conca`) también. El informe avisa cada corrección con el edificio original y el cargado.

## El año y la tabla

- El **año del plan** es un selector: desde dos años antes del año actual hasta tres años después. Si el nombre del archivo trae un año fuera de ese rango, también aparece. Se precarga con el año del nombre del archivo y puede cambiarlo.
- El **esquema** se elige en el paso **Conexión**, desde la lista de esquemas de la base. Es obligatorio y su valor por defecto es `public`. La lista se consulta con la conexión completa, incluida la contraseña. Si cambia servidor, puerto, base, usuario o contraseña, la lista se vuelve a consultar. El informe muestra la tabla que se usará.
- Si la tabla no existe, este trabajo la **crea** con sus columnas (`id`, `conca`, `edificio`, `cable`, `cd_zona`, `plan`, `fuente_geom`, `geom`, `fecha_actualizacion`). El informe dice si la creó.

## Pasos del asistente

| Paso | Qué se hace |
|---|---|
| **Conexión** | Servidor, base, usuario, contraseña y esquema. |
| **Archivo** | Elija el KML y revise el año. |
| **Revisar** | Resumen y tabla de destino. **Analizar sin cargar** o **Cargar ahora**. |
| **Ejecución** | Progreso de los pasos. |
| **Informe** | Tabla, si se creó, filas antes, filas insertadas, placemarks, avisos y bloqueos. |

### Conexión

![Paso Conexión con el esquema](images/12-plan-ftth-conexion.png)

### Archivo

![Paso Archivo con el año y la tabla de destino](images/13-plan-ftth-archivo.png)

### Revisar

![Paso Revisar con la confirmación marcada](images/14-plan-ftth-revisar.png)

## Analizar sin cargar y carga real

- **Analizar sin cargar** valida el KML, crea la tabla si falta y cuenta las filas, y después deshace todo. No deja cambios.
- **Cargar ahora** pide escribir de nuevo la contraseña y marcar la confirmación. La carga real **vacía la tabla del año** y la vuelve a llenar con los placemarks del KML, en una sola transacción. Antes de escribir genera un respaldo para revertir.

![Informe de un análisis sin cargar](images/15-plan-ftth-informe-analisis.png)

![Informe de una carga real, con el respaldo para revertir](images/16-plan-ftth-informe-carga.png)

Conviene hacer siempre el análisis antes de la carga real. Si el informe trae bloqueos, la carga real se detiene antes de escribir.

## Descargar KML

Después de una **carga real**, el informe ofrece el botón **Descargar KML**. El archivo se llama `Plan_FTTH_<año>.kml` (por ejemplo `Plan_FTTH_2026.kml`), está en WGS 84 y contiene solo las filas del año del plan. Cada placemark tiene como nombre el `conca` y como descripción el `fuente_geom`, si no está vacío.

El **análisis sin cargar** no ofrece KML. El archivo se guarda en el servidor durante **7 días**. Si el servidor se reinicia, el enlace de descarga deja de funcionar: descárguelo antes.

Si algo falla, vea [Solución de problemas](solucion-de-problemas.md).
