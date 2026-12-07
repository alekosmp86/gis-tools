---
title: "Carga de ejes de calles"
order: 7
group: "Otros trabajos"
---

# Carga de ejes de calles

Este trabajo lleva los **ejes de vías de circulación** que publica IDEUy a las tablas de carto: tramos de calle (`carto.road_section`), vías de circulación (`carto.circulation_way`), direcciones maestras, vértices de ruteo y puntos de acceso. Compara el archivo con lo que hay en carto, resuelve solo lo que las reglas permiten decidir y **le pide a usted que decida el resto**. Tiene su propia tarjeta en la lista de trabajos, **Carga de ejes de calles**, y su propio asistente.

## Reglas que nunca se rompen

- **No se borra ningún punto de acceso** (`carto.access_point`). Solo se actualiza a qué tramo y a qué calle pertenece.
- **Un tramo con puntos de acceso no se quita mientras sus puntos no tengan destino.** Si el archivo ya no lo trae y tiene puntos, queda como está hasta que usted lo resuelva en el mapa.
- La carga real es **una sola transacción** y escribe un **respaldo para revertir** antes de la primera escritura. Si algo no cuadra, no se escribe nada.

## 1. Cargar los ejes en staging

> [!WARNING]
> La tabla `bdj_carto.ide_ejes_tramos` **debe estar cargada antes** de analizar o cargar: el trabajo no descarga los datos.

La capa es `ideuy:ejes_viales_ide` del WFS de IDEUy, de todo el país, con una fila por tramo. Está en la herramienta de vigilancia como la fuente **IDEUY - Ejes Viales**:

```
https://mapas.ide.uy/geoserver-vectorial/ideuy/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=ideuy:ejes_viales_ide&outputFormat=SHAPE-ZIP
```

1. Abra **DB vs. Shapefile**, conecte la base y elija `bdj_carto.ide_ejes_tramos`.
2. En **Capa Espacial**, use la pestaña **Catálogo Cartográfico** y elija **IDEUY - Ejes Viales** (o descargue el `.zip` con la dirección de arriba y súbalo).
3. Elija el modo **Reemplazo completo**.
4. En **Mapeo de Columnas**, asigne cada campo a la columna del mismo nombre y la geometría a `geom`.

| Columnas | Observación |
|---|---|
| `tramo_id`, `via_id`, `via_nombre`, `via_tipo`, `fuente_via`, `depto`, `localidad`, `geom` | **Obligatorias**: el trabajo las usa. |
| `ruta_num`, `loc_iso`, `modified_by` | Opcionales. |
| `last_modification`, `feat_date_gvol`, `feat_version_gvol` | Opcionales. En el shapefile los nombres vienen cortados a 10 caracteres. |
| `fechacarga` | No se mapea: la base la completa sola. |

La columna `geom` de la tabla es `geometry(MultiLineString, 32721)`. **Compruebe la carga** apenas termina:

```sql
SELECT count(*), count(geom), max(fechacarga) FROM bdj_carto.ide_ejes_tramos;
```

Los dos primeros números deben coincidir.

El trabajo también lee `bdj_carto.ine_localidades_pg` (localidades del INE), que ya debe existir con datos. No se actualiza con cada carga de ejes.

El **Reemplazo completo** no filtra geometrías. Las filas con geometría inválida, colapsada o de menos de 1 m (sin puntos de acceso) se ven en el análisis, en **Geometría inválida, colapsada o menor de 1 m**, y la carga las omite.

## 2. Los pasos del asistente

| Paso | Qué se hace |
|---|---|
| **Conexión** | Servidor, base de datos, usuario y contraseña. La contraseña no se guarda en el perfil. |
| **Tablas** | Los ejes de origen, las tablas de carto que se cargan y las de referencia, cada una con su esquema. Aquí se elige el **Departamento**. |
| **Revisar** | Resumen de la conexión y las tablas. **Analizar** corre el análisis sin tocar la base. **Cargar ahora** se habilita solo después de analizar estas mismas tablas, sin bloqueos y con la contraseña escrita. |
| **Resultado** | Progreso del análisis, informe con sus listas y, tras una carga real, el resultado y el respaldo. |

### Tablas que se usan

| Tabla | Uso |
|---|---|
| Ejes de vía de circulación (origen) | La tabla de staging de la sección 1. Solo se lee. |
| Tramos de calle | Se escribe. |
| Vías de circulación | Se escribe. |
| Direcciones maestras | Se escribe. |
| Vértices de ruteo | Se escribe. |
| Puntos de acceso | Se escribe: solo cambia a qué tramo y calle pertenecen. |
| Direcciones | Solo se lee. |
| Localidades INE | Solo se lee. |
| Departamentos | Solo se lee. |
| Padrones | Solo se lee. |

### Limitar a un departamento

El campo **Departamento** limita el análisis y la carga a un departamento; con **Todos** se procesa todo el país. Un `reftramo` entra en el alcance si su fila del archivo o su tramo en carto tiene el centro de su geometría dentro del polígono del departamento. Las divisiones manuales que usted elija entran aunque sean de otro departamento. El alcance es el mismo en el análisis y en la carga.

Cambiar la conexión, una tabla o el departamento borra las elecciones hechas sobre el análisis (copias, divisiones manuales y aceptaciones). Hay que analizar de nuevo.

## 3. El análisis

El análisis lee todo y no modifica nada: el informe empieza con el aviso **Análisis: no se modificó ninguna tabla.** Las tarjetas del resumen dicen qué hay:

| Tarjeta | Qué significa |
|---|---|
| Filas del archivo | Filas de staging dentro del alcance. |
| Calles nuevas | Calles (`idcalle`) que no existen en carto. Se crean al cargar. |
| Calles renombradas | Calles cuyo nombre en carto no coincide con el del archivo. Se aceptan una por una. |
| Cambios de atributos | Tramos con el mismo trazado y distinto nombre, calle, tipo o fuente. Se actualizan al cargar. |
| Renumerados | Mismo trazado con otro `reftramo`: sus puntos de acceso pasan al número nuevo. Se hace al cargar. |
| de ellos, eligiendo por geometría | Parte de los renumerados, los que se eligieron por geometría. |
| Candidatos descartados | Reftramos nuevos de la misma calle y trazado que ya se renumeran a otro reftramo. No se cargan. |
| Renumerados retenidos | Renumeración no aplicada: ambos tramos quedan como están y sus puntos no se mueven. |
| Divisiones y reemplazos | Un tramo actual pasa a uno o más tramos nuevos. Se decide en la sección 4. |
| Unidos | Varios tramos actuales pasan a un solo tramo nuevo. Se decide en la sección 4. |
| Se quitan automáticamente | Tramos sin puntos de acceso ni reemplazo. Se quitan al cargar. |
| Se conservan por candidato descartado | Tramos que se quedan porque la fila que los reemplazaría fue descartada. |
| Repetidos por localidad | El mismo tramo aparece en varias localidades. Las reglas de localidades y padrones deciden qué copia queda; no requiere elección. |
| Varias copias sin decidir | Tramo con varias copias que ninguna regla decide. Se elige una a mano (sección 4). |
| Gemelos por geometría | Tramos distintos con la misma geometría. Se queda el que tiene más puntos de acceso (sección 4). |
| Geometría inválida, colapsada o menor de 1 m | Filas que la carga omite. |

**Todos los indicadores** del informe muestra el detalle, incluidos los problemas del archivo.

### Bloqueos para la carga

La sección **Bloqueos para la carga** lista lo que impide cargar. Mientras haya un bloqueo, **Cargar ahora** no se ofrece:

- Filas con un `reftramo` que no es un entero.
- Filas con el `idcalle` vacío.
- Filas con caracteres dañados (�) en nombre, localidad o departamento. Corrija la codificación del archivo y vuelva a cargar.
- Tipo de vialidad fuera de la tabla de tipos.
- Fuente fuera de la tabla de fuentes.

Las filas con geometría nula o vacía no bloquean: se omiten, pero su `reftramo` sigue contando, así que el tramo de carto con ese `reftramo` no se quita por esa fila.

## 4. Lo que usted decide

Las listas de **Unidos**, **Calles renombradas** y **Gemelos por geometría** tienen una columna **Aceptar**, con **Aceptar todos** y **Rechazar todos** para la lista. Las divisiones se deciden en **Revisar puntos**. Lo que no se acepta no se carga.

Las aceptaciones no requieren analizar de nuevo: se envían con **Cargar ahora**. **Analizar con mis elecciones** solo hace falta después de elegir copias o divisiones manuales.

> [!WARNING]
> Al volver a analizar se conservan las divisiones aceptadas y los destinos de sus puntos. Las aceptaciones de **Unidos**, **Calles renombradas** y **Gemelos por geometría** **se pierden**: márquelas de nuevo. Conviene elegir copias y divisiones manuales primero.

### Divisiones y reemplazos

En la columna **Estado** cada tramo aparece como **Listo para aceptar**, **Requiere revisión (N de M resueltos)**, **Aceptado** o **No aceptable**. Con **Revisar puntos** se abre cada punto de acceso con su destino:

- **Sugerido** es el tramo más cercano. El punto es **Ambiguo** si el segundo tramo más cercano está a menos de 5 m más lejos que el primero, o si el destino no es evidente. Si no tiene coordenada (**Sin coordenada**), elija usted el tramo.
- Los puntos a más de 25 m de todo tramo nuevo solo se cuentan. En cambio, piden decisión los puntos cuyo tramo nuevo queda más de 25 m más lejos que el tramo actual, y todos los puntos de un reemplazo cuyo tramo actual mide menos de 2 m o cuyo tramo nuevo es más de 3 veces más largo.
- **Aceptar sugeridos** acepta la sugerencia de los puntos ambiguos.
- **Aceptar tramo** solo está disponible cuando todos los puntos tienen destino y ninguno está ligado al tramo por id. Al aceptarlo, sus puntos pasan a los tramos elegidos y el tramo actual se quita.
- Un tramo **Retenido** no se puede aceptar con el análisis tal como está.

### Unidos

Varios tramos actuales que el archivo reemplaza por uno nuevo. Se acepta fila por fila: al aceptar, los tramos viejos pasan al tramo nuevo y sus puntos de acceso se mueven a él.

### Tramos sin reemplazo con puntos de acceso

Si un tramo actual ya no está en el archivo, no tiene reemplazo y **tiene puntos de acceso**, no se quita ni se adivina adónde van sus puntos. Con **Resolver en el mapa** se abre un mapa con el tramo viejo (rojo), sus puntos de acceso y los tramos nuevos cercanos. Recorra los casos con **Anterior** y **Siguiente**.

![Tramo cuyo candidato no lo cubre](images/ejes-04-resolver-sin-cobertura.png)

- Elija tramos nuevos en el mapa o en la lista: **uno lo reemplaza, dos o más lo dividen**. Su elección anula el umbral de cobertura.
- **Radio de búsqueda (m)** e **Incluir otras calles** amplían los candidatos. Cada tramo muestra su largo, **Cubierto** (cuánto del tramo viejo cubre) y su distancia (**Cerca**, **A**).
- Con un candidato elegido, el mapa pinta los puntos de acceso según el tramo al que irían. Es **orientativo**: el resultado real lo muestra el análisis con sus elecciones.
- **Aplicar** guarda la elección como división manual. Aparece en **Mis divisiones manuales**, donde se puede **Quitar**. Pulse **Analizar con mis elecciones** para verla aplicada.
- **Ignorar** marca el tramo como revisado: queda como está, con sus puntos. Es solo una marca de la pantalla y no cambia la carga. **Reabrir** la deshace.

![Cobertura parcial](images/ejes-05-resolver-cobertura-parcial.png)

#### Divisiones manuales ignoradas

Una división manual no se puede aplicar si el tramo viejo sigue en el archivo o se renumera, si una pieza ya está en carto con otra geometría, o si una pieza no está disponible (no es nueva, tiene varias copias o se renumera). El informe las lista, **Cargar ahora** no se ofrece y el mensaje dice cuáles son. Quite esas divisiones o corríjalas, y pulse **Quitar las divisiones ignoradas y analizar de nuevo**.

### Unir varios tramos viejos en uno nuevo

Cuando un tramo nuevo largo reemplaza a varios tramos viejos, marque los viejos en **Unir con otros tramos viejos**. **Marcar cubiertos** marca de una vez los que el tramo nuevo cubre. Todos pasan al tramo nuevo (uno los une, varios los reparten).

![Unión en la Ruta 14](images/ejes-06-resolver-union.png)

### Calles renombradas

Cambiar el nombre de una calle afecta a **todas** las filas de ese `idcalle` en las vías de circulación, por eso cada cambio se acepta de forma explícita.

![Calles renombradas](images/ejes-07-calles-renombradas.png)

- Se compara sin mayúsculas, tildes ni espacios repetidos: solo aparecen las diferencias reales.
- Al aceptar se actualizan el nombre, el nombre corto, el tipo de vía y la fuente, con los valores del archivo.
- Si el archivo trae **más de un nombre** para la calle, elija en **Nombre nuevo** cuál se escribe (**Elegir nombre…**). **Aceptar** queda deshabilitado hasta elegir.
- Lo que no se acepta no cambia nada.

### Varias copias sin decidir

Si un tramo tiene varias copias y ninguna regla decide cuál se queda, aparece en **Varias copias sin decidir**. Elija una copia por tramo (**Elegir copia**, o **Elegir esta copia** en el mapa) y pulse **Analizar con mis elecciones**. Las copias que no elija no se escriben. Una copia sin departamento o localidad no se puede elegir. La columna **Esperan** cuenta las renumeraciones y divisiones retenidas hasta que el tramo tenga una sola copia.

### Gemelos por geometría

Son tramos distintos con la misma geometría. Se queda el que tiene más puntos de acceso. En **Gemelos por geometría** se acepta quitar los demás: los que están en carto se quitan y sus puntos pasan al que se queda. Los que no están en carto no se cargan.

## 5. Cargar

**Cargar ahora** está en el paso **Revisar** y en **Resultado**, junto al informe. Solo se ofrece después de un análisis de estas mismas tablas y con las mismas elecciones, sin bloqueos ni divisiones manuales ignoradas, y con la contraseña escrita en el paso **Conexión**.

Al cargar, la herramienta:

1. Bloquea las tablas y comprueba que el análisis sigue vigente. Si el archivo o los tramos de carto cambiaron desde el análisis, no escribe nada y pide analizar de nuevo.
2. Escribe el **respaldo para revertir** antes de la primera escritura.
3. Aplica los cambios: vías de circulación, tramos, direcciones maestras, puntos de acceso y topología de ruteo.
4. Comprueba que lo escrito coincida con lo analizado y confirma todo en una sola transacción. Si algo no cuadra, se revierte.

Si falla el `COMMIT`, el informe dice que el resultado es desconocido: verifique las tablas antes de volver a cargar.

### Lo que se omite y se informa

La carga no se detiene por las filas que no puede aplicar. Las omite y las lista en **Omitidos, sin aplicar**, con su motivo. **Omitidos por motivo (conteo completo)** cuenta todas. Los motivos frecuentes son:

- **No aceptado en el análisis**: usted no lo aceptó.
- **Puntos de acceso sin destino automático: requiere revisión**: no todos sus puntos tienen destino.
- **Un tramo nuevo también es pieza de otra división o unión: no se aplica**.
- **Tiene puntos de acceso: no se quita** y **Puntos de acceso ligados por id: el tramo no se quita**.
- **Sin reftramo: no se puede verificar**.
- **El gemelo que se queda no se carga**: el tramo queda como está y sus puntos no se mueven.
- **Sus puntos se moverían a un reftramo que no existirá después de la carga**: el tramo queda como está.
- **Renumeración no aplicada**: ambos tramos quedan como están.

**Tramos sobrantes (no se borran)** son tramos de carto cuyo `reftramo` sigue en el archivo pero no coincide con ninguna de sus copias. Se informan y no se tocan.

### Lo que sí detiene la carga

Algunos casos detienen la carga sin guardar nada, y la pantalla **Resultado** muestra el motivo en un mensaje de error:

- El análisis cambió desde que se hizo: vuelva a analizar. El mensaje dice qué cambió.
- Una división manual ignorada, que el mensaje nombra.
- Falta elegir el nombre de una calle renombrada.
- Faltan privilegios, secuencias o pgRouting (ver **Permisos**).
- Un bloqueo del archivo: se comprueban otra vez al cargar.
- Un tramo cuya geometría sigue en varias partes después de unirla (`ST_LineMerge`). El análisis no lo avisa.
- Con un departamento elegido: el departamento no está en la tabla de departamentos o el archivo no tiene tramos de ese departamento. También detiene el análisis.

### Respaldo para revertir

El informe ofrece **Descargar respaldo**. Para revertir, descomprima el `.gz` y ejecute el `.sql` completo contra la base, con psql o con pgAdmin / cualquier cliente SQL. Restaura los vértices de ruteo, los tramos y las direcciones maestras borrados, los tramos tocados, los puntos de acceso movidos y los nombres de calle. Borra lo que la carga creó: tramos, vías, direcciones maestras y vértices de ruteo nuevos.

> [!WARNING]
> El respaldo solo sirve antes de cualquier reconstrucción posterior de la topología. El servidor guarda una copia temporal durante 7 días; si se reinicia, los enlaces de descarga dejan de funcionar. Descárguelo antes.

### Qué hacer después

Las vistas materializadas de ejes **no se actualizan solas**. Después de una carga que modificó tablas, el informe muestra las sentencias que un administrador debe ejecutar, en este orden, para que el mapa y los servicios vean los cambios: `mv_road_section`, `mv_addresses_2_0` y `mv_direcciones_tlk_full_v2`.

## Permisos

La carga revisa los privilegios antes de escribir. Si falta alguno, no escribe nada y el informe dice cuál:

| Tabla | Privilegios |
|---|---|
| Tramos de calle | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| Vías de circulación | `SELECT`, `INSERT`, `UPDATE` (para renombrar calles) |
| Direcciones maestras | `SELECT`, `INSERT`, `DELETE` |
| Puntos de acceso | `SELECT`, `UPDATE` |
| Vértices de ruteo | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |

En cada tabla que se escribe hace falta además `UPDATE`, `DELETE` o `TRUNCATE` para bloquearla.

Además hace falta `EXECUTE` sobre `pgr_createTopology` y los índices que pgRouting necesita. Sin ellos la carga se detiene; el análisis solo lo informa.

Con las secuencias de ids:

- Si usted tiene `UPDATE` sobre la secuencia, la carga la ajusta antes de insertar.
- Si no lo tiene, la secuencia debe estar ya por encima del mayor id de la tabla. Si lo está, la carga sigue; si no, se detiene antes de escribir y el informe dice qué secuencia pedir que ajusten.

Un aviso de que `ANALYZE` de una tabla de carto se omitiría porque no es propietario de la tabla **no detiene la carga**: es solo una advertencia.

## Problemas frecuentes

| Qué se ve | Qué hacer |
|---|---|
| «No hay tramos nuevos cerca de este tramo con el radio elegido.» | Amplíe el **Radio de búsqueda (m)** o marque **Incluir otras calles**. Si aparecen muchos tramos sin reemplazo de golpe, revise antes la carga de staging (sección 1). |
| «El análisis tiene bloqueos: revise la lista de bloqueos del informe.» | Corrija en el origen el dato que indica **Bloqueos para la carga** y analice de nuevo. |
| «Falta la contraseña de la conexión…» | Escríbala en el paso **Conexión** y analice de nuevo. |
| «Este análisis no incluye sus elecciones actuales…» | Pulse **Analizar con mis elecciones**. |
| «… división(es) manual(es) se ignoraron…» | Quite esas divisiones o corríjalas, y pulse **Quitar las divisiones ignoradas y analizar de nuevo**. |
| «Los ejes de origen o los tramos de destino cambiaron desde el análisis; vuelva a analizar.» | Analice de nuevo. El mensaje dice qué cambió. |
| «No se pudo confirmar el COMMIT» | Verifique las tablas antes de volver a cargar. |

Si algo falla, vea también [Solución de problemas](solucion-de-problemas.md) y [Descargar el informe](descargar-informe.md).
