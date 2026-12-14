---
title: "Carga de localidades MDM"
order: 11
group: "Otros trabajos"
---

# Carga de localidades MDM

Este trabajo lleva a carto las **localidades de Antel** que define el equipo MDM, y el código que cada sistema (ACM, TLK y TINCO) usa para cada una. Tiene su propia tarjeta en la lista de trabajos y su propio asistente. Reemplaza el flujo manual anterior (Kettle y SQL).

## De dónde salen los datos

El equipo MDM envía dos hojas de cálculo en cada versión, `LocalityCatalog-vX.Y` (catálogo) y `LocalityMapping-vX.Y` (asignación). Acepta `.xls` y `.xlsx`. Los archivos se leen en el navegador y no se guardan en el servidor.

| Archivo | Columnas esperadas | Qué trae |
|---|---|---|
| Catálogo | `code`, `name`, `isoCode` | Una fila por localidad. `isoCode` son las dos primeras letras del código. |
| Asignación | `code`, `system`, `systemCode` | Una fila por código y sistema (`ACM`, `TLK` o `TINCO`). El código de ACM puede venir como número: `12.0` se guarda como `12`. |

## Las dos etapas

El trabajo tiene dos etapas. Entre una y otra, el usuario refresca las vistas de geometría en la base.

| Etapa | Qué hace | Archivos |
|---|---|---|
| **Catálogo y asignación** (etapa 1) | Lleva los archivos a la tabla de staging y a `carto.locality_mdm`. | Sí, dos archivos |
| **Sin mapeo** (etapa 2) | Mantiene `bdj_carto.locality_mdm_sin_mapeo` con las localidades que no tienen geometría en las vistas, y completa geometrías donde ya hay código. | No: lee las tablas de la base |

El **orden de refresco** es el siguiente. La herramienta **no ejecuta** los refrescos: muestra las sentencias al final de cada etapa para que las corra el usuario o su DBA.

1. Etapa 1 (catálogo y asignación). Al final muestra:
   - `REFRESH MATERIALIZED VIEW bdj_carto.mv_localidad_mdm_con_geometria_full;`
   - `REFRESH MATERIALIZED VIEW bdj_carto.mv_localidad_mdm_con_geometria_no_oficial;`
2. Refrescar esas dos vistas en la base.
3. Etapa 2 (Sin mapeo). Al final muestra:
   - `REFRESH MATERIALIZED VIEW bdj_carto.mv_locality_mdm_unificada;`
   - `REFRESH MATERIALIZED VIEW carto.mv_locality_mdm_full;`

La vista `mv_locality_mdm_unificada` es la unión de las vistas de geometría y de `locality_mdm_sin_mapeo`, con un índice único en `code`. Por eso la etapa 2 no deja pasar un código que ya esté en una vista (ver bloqueos).

## Cómo se usa

1. **Conexión**: elija la etapa, el servidor, la base, el usuario y la contraseña. La contraseña no se guarda en el perfil.
2. **Archivos** (solo etapa 1): elija el catálogo y la asignación. Si falta una columna o el archivo no tiene filas, el error aparece antes de enviar nada. La etapa 2 salta este paso.
3. **Tablas**: en la etapa 1, staging (`bdj_carto.antel_locality_mdm`) y final (`carto.locality_mdm`). En la etapa 2, sin mapeo (`bdj_carto.locality_mdm_sin_mapeo`), final, las dos vistas de geometría, las unidades territoriales (INE), Correo y las dos vistas del refresco final. Cada rol debe apuntar a una tabla distinta.
4. **Revisar**: **Analizar** no cambia nada. **Cargar ahora** pide la contraseña otra vez y la confirmación.
5. **Resultado**: el informe, el respaldo para revertir y el siguiente paso.

## Qué informa el análisis

- Localidades **nuevas**: códigos del catálogo que no están en la tabla final.
- Localidades **cambiadas**: códigos que ya están y cambiaron alguna columna, con las columnas que cambian.
- **Renombradas**: cambiadas cuyo nombre cambió. Se actualizan con el nombre y el alias nuevos y se listan aparte.
- **Sin cambios**.
- Localidades que están en la tabla final y **no** en los archivos. Se mantienen y se listan.

## Etapa Sin mapeo

Antes de escribir, el análisis clasifica cada caso. Todo es de solo lectura hasta la carga real.

- **Nuevas sin mapeo**: localidades de `carto.locality_mdm` que no están en ninguna de las dos vistas de geometría ni en la tabla sin mapeo. Se insertan en la tabla sin mapeo, con los datos y las fechas de la tabla final. Su `localidad_codigo_cnv`, su `fuente_geometria` y su geometría quedan vacíos.
- **Ya en una vista** (bloqueo): filas de la tabla sin mapeo cuyo código ya está en una de las vistas. Duplicarían el código en la vista unificada y su refresco fallaría. La carga real se detiene antes de escribir nada, y la herramienta **no las borra**: quítelas a mano.
- **Fuera de la tabla final**: filas de la tabla sin mapeo cuyo código no está en `carto.locality_mdm`. Se listan y se mantienen.
- **Geometría desde INE o Correo**: filas con `localidad_codigo_cnv` y sin geometría. Se busca primero en las unidades territoriales (INE: `ut_iso_code = localidad_codigo_cnv`, unidad `LOCALIDAD CENSAL`); si no hay, en `bdj_carto.correo_localidades_no_oficial` (`codloc_cor = localidad_codigo_cnv`). La geometría se transforma al SRID de la columna `geometry` de la tabla sin mapeo, que sale de su tipo. Una columna sin SRID es un bloqueo.
- **Sin fuente de geometría**: tienen `localidad_codigo_cnv`, pero ni INE ni Correo tienen geometría para ese código. Se listan.
- **Necesitan que alguien elija el código**: sin geometría y sin `localidad_codigo_cnv`. Se listan al final, con el código de cada una.

La carga real corre en una sola transacción: bloquea la tabla sin mapeo, vuelve a clasificar, escribe el respaldo, inserta, completa geometrías desde INE y luego desde Correo, actualiza las estadísticas y confirma. Si el número de filas escritas no coincide con el análisis, revierte todo. Las geometrías solo se completan donde no hay geometría: nunca se sobrescribe una geometría ni una `fuente_geometria` que ya exista.

## Bloqueos y avisos

Los **bloqueos** impiden la carga real y no escriben nada: catálogo vacío, código que no tiene 5 caracteres, código sin nombre, código repetido en el catálogo, valor más largo que su columna, sistema desconocido, par código-sistema repetido, y código de la asignación que no está en el catálogo. Un archivo sin ninguna de las columnas esperadas se rechaza antes de enviar nada.

En la etapa 2, un código repetido en la tabla sin mapeo es también un bloqueo, porque no se sabría qué fila revertir. Y una fuente con geometrías de SRID 0 o desconocido, entre las filas que pueden coincidir con un código de la tabla, bloquea la carga.

Los **avisos** no impiden la carga: códigos del catálogo sin ninguna asignación (por ejemplo `MAPSS` y `ROSIP` en la versión 1.31), y `isoCode` distinto de las dos primeras letras del código. En ese caso vale siempre `LEFT(código, 2)`.

## Qué no toca nunca el trabajo

- **No borra** filas de `carto.locality_mdm` ni de `bdj_carto.locality_mdm_sin_mapeo`. Las localidades que no vienen en los archivos se mantienen y se informan.
- **Etapa Sin mapeo**: no sobrescribe geometrías ni `fuente_geometria` existentes, no elige `localidad_codigo_cnv`, no ejecuta `REFRESH MATERIALIZED VIEW` y no escribe en las vistas ni en las fuentes de geometría.
- **No cambia la geometría** de `carto.locality_mdm` (la columna `geometry` no se lee ni se escribe).
- **No cambia la fecha de alta**: solo las altas nuevas la reciben, y la fecha de actualización se pone en las altas y en los cambios.
- **No elige** `localidad_codigo_cnv` ni `localidad_catastral_codigo_legado`: esas decisiones son manuales.
- **No trunca** el staging: lo vacía con `DELETE` y lo vuelve a llenar.

## Transacción y respaldo

La carga real es una sola transacción. Antes de escribir, escribe un respaldo en `.sql.gz`:

- Etapa 1: dos respaldos, el contenido anterior del staging (para restaurarlo entero) y el de la tabla final: un `DELETE` de las localidades nuevas que la carga inserta, y los valores anteriores de las localidades que se van a cambiar.
- Etapa 2: un respaldo con un `DELETE` de los códigos que la carga inserta en la tabla sin mapeo, y las geometrías y fuentes anteriores de las filas que completó. Los `DELETE` solo están en el archivo: el trabajo nunca los ejecuta.

Para revertir, descomprima el `.gz` y ejecute el `.sql` completo contra la base.

Si el COMMIT falla, el resultado es **desconocido**: el informe lo dice y hay que verificar la tabla final (o la tabla sin mapeo, en la etapa 2) antes de volver a cargar.

## Verificación

Con los archivos de la versión 1.31 y la base de desarrollo, el análisis debe dar cero localidades nuevas y cero cambiadas, y dejar `MAPSS` y `ROSIP` como avisos.

Si algo falla, vea [Solución de problemas](solucion-de-problemas.md).
