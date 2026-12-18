---
title: "Carga de localidades MDM"
order: 11
group: "Otros trabajos"
---

# Carga de localidades MDM

Este trabajo lleva a carto las **localidades de Antel** que define el equipo MDM, el código que cada sistema (ACM, TLK y TINCO) usa para cada una, y la **forma** de cada localidad. Tiene su propia tarjeta en la lista de trabajos y su propio asistente. Reemplaza el flujo manual anterior (Kettle y SQL).

## De dónde salen los datos

El equipo MDM envía dos hojas de cálculo en cada versión, `LocalityCatalog-vX.Y` (catálogo) y `LocalityMapping-vX.Y` (asignación). Acepta `.xls` y `.xlsx`. Los archivos se leen en el navegador y no se guardan en el servidor.

| Archivo | Columnas esperadas | Qué trae |
|---|---|---|
| Catálogo | `code`, `name`, `isoCode` | Una fila por localidad. `isoCode` son las dos primeras letras del código. |
| Asignación | `code`, `system`, `systemCode` | Una fila por código y sistema (`ACM`, `TLK` o `TINCO`). El código de ACM puede venir como número: `12.0` se guarda como `12`. |

## Las dos etapas y el refresco

El trabajo tiene dos etapas. La herramienta **no ejecuta** ningún `REFRESH`: muestra la sentencia al final de cada etapa para que la corra el usuario o su DBA.

| Etapa | Qué hace | Archivos |
|---|---|---|
| **Catálogo y asignación** (etapa 1) | Lleva los archivos a la tabla de staging y a `carto.locality_mdm`. | Sí, dos archivos |
| **Geometrías** (etapa 2) | Escribe la forma de cada localidad en su fila de `carto.locality_mdm`: la oficial, o la que se elige a mano o desde un archivo de forma. | No: lee las tablas de la base |

El orden es: etapa 1, después etapa 2, y al final refrescar la vista final:

```sql
REFRESH MATERIALIZED VIEW carto.mv_locality_mdm_full;
```

Una localidad del catálogo que no tiene forma queda en la tabla sin geometría (`geometry` vacío) hasta que se resuelva en Revisar.

**Localidades sin geometría**: se mantienen en la vista final con geometría nula, como antes. Hay que tenerlo en cuenta en las aplicaciones que la leen.

**Antes de usar la etapa Geometrías**: la aplicación debe desplegarse después de correr en cada entorno los scripts de migración 01 (columnas de forma en `carto.locality_mdm`) y 02 (copia de los datos). El script 03 (vista final) no bloquea el despliegue: solo hace falta para que el refresco muestre las formas.

## Cómo se usa

1. **Etapa**: se elige arriba, fuera del formulario de conexión. Cambiarla conserva la conexión (servidor, base, usuario y contraseña); se borran solo las elecciones, la confirmación, el archivo de forma y el resultado anterior.
2. **Conexión**: elija el servidor, la base, el usuario y la contraseña. La contraseña no se guarda en el perfil.
3. **Archivos** (solo etapa 1): elija el catálogo y la asignación. Si falta una columna o el archivo no tiene filas, el error aparece antes de enviar nada. La etapa 2 salta este paso.
4. **Tablas**: en la etapa 1, staging (`bdj_carto.antel_locality_mdm`) y final (`carto.locality_mdm`). En la etapa 2, final (`carto.locality_mdm`), unidades territoriales (`carto.mv_territorial_unit_full`) y la vista final para el texto del refresco. Cada rol debe apuntar a una tabla distinta.
5. **Revisar**: **Analizar** no cambia nada. En la etapa 2 aquí también se eligen las formas que faltan (ver abajo). **Cargar ahora** pide la contraseña otra vez y la confirmación.
6. **Resultado**: el informe, el respaldo para revertir y el siguiente paso.

## Etapa 1: catálogo

El análisis compara cada código con `carto.locality_mdm`:

- Localidades **nuevas**: códigos del catálogo que no están en la tabla final.
- Localidades **cambiadas**: códigos que ya están y cambiaron alguna columna, con las columnas que cambian.
- **Renombradas**: cambiadas cuyo nombre cambió. Se actualizan con el nombre y el alias nuevos y se listan aparte.
- **Sin cambios**.
- Localidades que están en la tabla final y **no** en los archivos. Se mantienen y se listan.

La etapa 1 crea las filas de los códigos nuevos y nunca escribe las columnas de forma: esas las escribe la etapa 2.

## Etapa 2: formas

Cada código tiene su fila en `carto.locality_mdm`. La etapa 2 escribe solo estas columnas de forma:

- `oficial` (verdadero si la forma es oficial), `origen`, `fuente`, `codigo_fuente`, `nombre_fuente`, `fuente_ref` y `geometry`.
- `date_update_geometria`, con la fecha de la carga.

`origen` dice cómo llegó la forma: `automatico` para las filas de la regla oficial, y `manual` para las elecciones de Revisar y las formas de un archivo. `date_alta`, `date_update`, el nombre y los códigos del sistema no se escriben en esta etapa.

Las formas oficiales salen de las unidades territoriales INE. Las reglas están en el código y son de solo lectura:

- **Oficial**, en este orden, la regla más baja gana por código; si hay empate, gana el `ut_id` más bajo:
  1. el código es el `ut_iso_code` de una unidad `LOCALIDAD CENSAL`;
  2. `iso_code` más `system_code_tlk` es el `ut_iso_code` de una unidad `LOCALIDAD CENSAL`;
  3. las dos primeras letras del código son el `vmcp_code_dpto` y el alias es el `ut_name` de una unidad `LOCALIDAD CATASTRAL`.

El análisis separa cada caso (no se crea ninguna fila):

- **Geometrías oficiales nuevas**: filas sin forma que tienen una coincidencia oficial.
- **Reemplazadas por una geometría oficial**: filas con forma elegida a mano o de archivo, o con forma no oficial, cuyo código ahora tiene una oficial. La oficial reemplaza a la anterior; se listan con la fuente anterior.
- **Oficiales cambiadas**: filas oficiales cuya fuente o forma ya no coincide con la regla.
- **Con código sin geometría**: se completan desde INE, sin sobrescribir una forma ni una `fuente` existentes.
- **Con código y sin geometría en ninguna fuente**: se listan.
- **Sin geometría y sin código**: son las filas que hay que elegir en Revisar.

Las filas escritas desde Correo en cargas anteriores quedan como estaban: esta etapa ya no lee la tabla de Correo. Su forma nueva llega solo por el archivo de forma (ver abajo).

## Archivo de forma (opcional)

En Revisar, en la sección "Formas desde un archivo (opcional)", debajo de la elección de geometrías, puede subir un shapefile (el `.zip`, o el `.shp`, `.dbf` y `.prj` juntos). No es obligatorio. Sirve para completar las localidades sin geometría con las formas del archivo, o para actualizar formas no oficiales. La sección no toca nunca una forma oficial.

- **Capa de Correo**: la fuente **Localidades Correo (no oficiales)** del vigilante de cartografía la publica como ZIP. El ZIP no se guarda en el servidor: en la tarjeta de esa fuente, pulse **Editar** para ver la URL, descargue el ZIP a su equipo con esa URL y súbalo aquí. Elija como atributo de prefijo `codloc_cor`, como atributo de nombre `nombre` y ningún atributo de código: `codloc_cor` no es un código MDM, y el código exacto no encontraría casi nada. Escriba `CORREO` como fuente.
- Al cargar el archivo se preseleccionan los atributos que reconoce por nombre (sin distinguir mayúsculas): nombre `nombre`, `nombloc`, `name` o `nombre_loc`; código MDM `cloc_iso`, `codigo` o `code`; prefijo `codloc_cor`. Si el archivo no los trae, quedan en blanco (en el caso de Correo, `codloc_cor` queda como prefijo, no como código). Puede cambiarlos o quitarlos.
- Elija los atributos, todos opcionales: el código MDM (solo coincidencia exacta), el prefijo de departamento (se usan sus dos primeras letras) y el nombre. Escriba el nombre de la fuente, que se guarda en `fuente`. Es una sola etiqueta para todo el archivo: las fuentes por forma de la capa de Correo (CATASTRO, OSE...) se pierden, y en la vista esas filas muestran `ANC` en lugar de `ANC - CATASTRO`.
- Cada forma se busca por código (exacto, y también sin el prefijo `UY`); si no, por nombre igual al alias. El nombre debe además coincidir en las dos primeras letras: del atributo de prefijo si lo hay, o si no, del código. Sin prefijo ni código, el nombre tiene que ser único. Una forma que corresponde a una localidad ya tomada por otra forma del archivo, o a más de una localidad, es ambiguo y se ignora.
- Las formas se clasifican: **relleno** (la localidad no tiene forma, marcada por defecto), **actualiza** (la localidad tiene una forma no oficial, sin marcar por defecto), **oficial** y sin localidad (se ignoran).
- Al cargar, las formas aceptadas se escriben como elecciones manuales (`origen = manual`). El SRID sale del `.prj`; si no tiene un código EPSG conocido, el archivo se rechaza. Los registros sin geometría se omiten, y el resumen del archivo indica cuántos son. El archivo viaja con la carga: hay un máximo de 5000 registros y 8 MB de datos. La capa de Correo (unas 2038 formas, unos 5,6 MB) cabe con margen; un archivo mayor se rechaza con un mensaje en español.

## Elegir la geometría (Revisar)

En la etapa 2, Revisar lista las localidades sin geometría y sin código. La lista se lee al entrar en Revisar, con las tablas y la conexión elegidas: no hace falta analizar antes. Después de una carga real, al volver a Revisar la lista se vuelve a leer y las filas ya completadas desaparecen.

La lista y los lugares se leen con la contraseña escrita en el paso Conexión. Si falta, Revisar lo indica en lugar de mostrar la sección vacía.

Para cada localidad:

- **Elija la geometría** en el selector. Por defecto solo aparecen las unidades del mismo departamento que la localidad (sus dos primeras letras coinciden con las del código; por ejemplo, las de ARBGL son las de Artigas). Si el departamento no tiene ninguna, el selector lo indica: marque **Mostrar unidades de todos los departamentos** (arriba de la sección) para ver todas. Busca por nombre, código o departamento. Las **sugeridas** van primero en la lista desplegada, con un contorno y la etiqueta "Sugerida" dentro de la opción (el selector cerrado no se marca). Un lugar es sugerido cuando es del mismo departamento (sus dos primeras letras coinciden con las del código) y su nombre contiene el de la localidad, o al revés, por palabras completas (sin distinguir mayúsculas ni tildes). Si varios lugares cumplen, se marcan todos. Luego van las del mismo departamento y después el resto (solo con la casilla marcada); cada grupo va por orden alfabético de nombre. La lista tiene altura limitada y se desplaza dentro de la sección: el recuento de arriba indica cuántas localidades hay y cuántas están elegidas. Nada viene preseleccionado: una localidad puede quedar sin elegir.
- **Ver la forma en el mapa** muestra la geometría del lugar elegido, con el mapa compartido de las listas.
- **Quitar la elección** la deja otra vez sin geometría.

Los lugares son las unidades territoriales INE de la unidad `LOCALIDAD CENSAL`. Al cargar, la fila recibe `oficial = false`, `origen = manual`, el código, el nombre y `fuente_ref` del lugar elegido (la fuente es `INE`), y su geometría. Una elección no puede reemplazar una geometría oficial: un código con coincidencia oficial se rechaza como bloqueo. Una elección no válida detiene la carga antes de escribir nada: la localidad ya tiene geometría o código, el lugar ya no existe, o su SRID no se puede transformar.

La elección queda como `manual`. Una geometría oficial la reemplaza después.

## Bloqueos y avisos

Los **bloqueos** impiden la carga real y no escriben nada.

- Etapa 1: catálogo vacío, código que no tiene 5 caracteres, código sin nombre, código repetido en el catálogo, valor más largo que su columna, sistema desconocido, par código-sistema repetido, y código de la asignación que no está en el catálogo. Un archivo sin ninguna de las columnas esperadas se rechaza antes de enviar nada.
- Etapa 2: la tabla final o las unidades sin las columnas o los privilegios necesarios (incluido el `UPDATE` de cada columna de forma); la columna `geometry` sin SRID; una geometría oficial o de archivo con SRID 0 o desconocido; una elección que ya no es válida o que tiene geometría oficial.

Los **avisos** no impiden la carga: códigos del catálogo sin ninguna asignación (por ejemplo `MAPSS` y `ROSIP` en la versión 1.31), y `isoCode` distinto de las dos primeras letras del código. En ese caso vale siempre `LEFT(código, 2)`.

## Qué no toca nunca el trabajo

- **No borra filas** de `carto.locality_mdm`: la etapa 1 solo crea las filas de códigos nuevos, y las localidades que no vienen en los archivos se mantienen y se informan. La etapa 2 no crea ni borra filas.
- **No cambia** el nombre, el alias, los códigos de sistema, `date_alta` ni `date_update`: en la etapa 2 solo se escriben las columnas de forma.
- **Una forma oficial solo reemplaza** una forma no oficial, y una forma de archivo nunca reemplaza una oficial.
- **No ejecuta** `REFRESH MATERIALIZED VIEW` ni escribe en las unidades territoriales ni en la vista final.
- **No elige** una geometría por su cuenta: solo aplica las elecciones de Revisar.
- **No trunca** el staging: lo vacía con `DELETE` y lo vuelve a llenar.

## Transacción y respaldo

La carga real es una sola transacción.

- Etapa 1: antes de escribir, escribe un respaldo en `.sql.gz` con dos partes: el contenido anterior del staging (para restaurarlo entero) y el de la tabla final: un `DELETE` de las localidades nuevas que la carga inserta, y los valores anteriores de las localidades que se van a cambiar.
- Etapa 2: antes de escribir se guarda una copia temporal de las columnas de forma de las filas que la carga toca. Después de escribir, y antes del COMMIT, se genera el respaldo `.sql.gz`. Contiene un `UPDATE` por cada fila tocada, con la forma anterior (oficial, fuente, código, nombre, referencia, geometría, fecha de actualización de forma y origen). Cada línea se aplica solo si la fila sigue con el `origen`, la `fuente_ref`, la `fuente` y el `codigo_fuente` que dejó la carga, así que una fila cambiada después de la carga no se toca. Esa comprobación no ve un cambio que solo toque la geometría: una resincronización posterior que cambie únicamente la forma no se detecta. El respaldo no borra nada: el trabajo nunca ejecuta estas sentencias. Si el respaldo no se puede escribir, la carga se revierte entera.

Para revertir, descomprima el `.gz` y ejecute el `.sql` completo contra la base.

Si el COMMIT falla, el resultado es **desconocido**: el informe lo dice y hay que verificar la tabla final antes de volver a cargar.

## Verificación

Con los archivos de la versión 1.31 y la base de desarrollo, el análisis de la etapa 1 debe dar cero localidades nuevas y cero cambiadas, y dejar `MAPSS` y `ROSIP` como avisos.

Si algo falla, vea [Solución de problemas](solucion-de-problemas.md).
