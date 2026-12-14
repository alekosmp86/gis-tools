---
title: "Carga de padrones"
order: 1
group: "Carga mensual de padrones"
---

# Carga de padrones

Esta herramienta reúne los trabajos de base de datos que se repiten cada mes. Su trabajo principal es **Carga de padrones**, que lleva los datos del catastro a las tablas de carto en **etapas ordenadas**. Cada etapa tiene su propio asistente y su propio informe.

Se abre desde el portal, en la tarjeta **Trabajos de rutina**, o desde el menú. **Cargas de Coberturas** también se abre desde esta lista de Trabajos de rutina (y sigue teniendo su propia página). La página lista los trabajos; con **Abrir** se entra al trabajo y con **Volver a la lista** se regresa.

## Antes de empezar: cargar el staging

> [!WARNING]
> Los trabajos **no descargan ni cargan los datos de origen**. Las tablas de staging deben estar pobladas **antes** de usarlos; si no, trabajan con datos viejos o vacíos.

| Tabla de staging | Archivo de origen | La usa |
|---|---|---|
| `bdj_carto.catastro_paisrural` | `paisrural_shp.zip` | Etapa 1 |
| `bdj_carto.catastro_paisurbano` | `paisurbano_shp.zip` | Etapa 1 |
| `bdj_carto.catastro_paislocalidades` | `paislocalidades_shp.zip` | Etapa 2 |

Las tres se cargan con **DB vs. Shapefile** en modo **Reemplazo completo**. El paso a paso y el mapeo de columnas están en [Cargar padrones](cargar-padrones.md#cargar-el-staging) (rural y urbana) y en [Cargar localidades](cargar-localidades.md#cargar-el-staging).

## El orden del mes

| Orden | Qué se hace | Dónde |
|---|---|---|
| Antes | Cargar el staging (`catastro_paisrural`, `catastro_paisurbano` y `catastro_paislocalidades`) | **DB vs. Shapefile** (**fuera** de este trabajo) |
| Etapa 1 | [Cargar padrones](cargar-padrones.md) | Este trabajo |
| Etapa 2 | [Cargar localidades](cargar-localidades.md) | Este trabajo |
| Etapa 3 | [Actualizar unidades territoriales](unidad-territorial.md), con la opción de direcciones maestras | Este trabajo |
| Etapa 4 | [Actualizar padrones](actualizar-padron.md) | Este trabajo |
| Después | Correr la etapa 4 contra una tabla de prueba y, cuando el análisis esté conforme, contra `carto.padron`. Con la opción de direcciones maestras, la etapa 4 también enlaza los padrones nuevos | Este trabajo |

La etapa 4 puede correrse primero contra una tabla de prueba y después contra `carto.padron`, porque nunca cambia ids. En la carga real elimina automáticamente los padrones que ya no están en el catastro cuando nada los referencia. Si un padrón se subdividió, primero reasigna sus direcciones a la parte más cercana. Si un padrón conservado cambia de forma, reasigna el `id_padron` de las direcciones que quedan dentro de otro padrón. Las geometrías pendientes se pueden aceptar todas juntas con **Aceptar todas**. Con la opción **Enlazar direcciones maestras de los padrones** activada, la etapa 4 crea y enlaza la dirección maestra de cada padrón que no la tiene, y la etapa 3 hace lo mismo con cada unidad territorial, así que no hace falta correr ninguna etapa aparte para enlazarlas. La etapa **Completar unidades territoriales** ya no existe: su trabajo lo hace la opción de direcciones maestras de la etapa 3. No hay una etapa aparte para aplicar los padrones.

Fuera del orden del mes hay trabajos que se corren cuando hace falta, como la [Carga de centros ANEP](centros-anep.md), que reemplaza la tabla de centros educativos con los datos del WFS de IDEuy, la [Carga de ejes de calles](ejes-calles.md), que lleva los ejes de vías de circulación de IDEUy a los tramos de carto y reasigna sus puntos de acceso, y la [Carga Plan FTTH (KML)](plan-ftth.md), que carga un plan FTTH desde un KML en la tabla de su año, y la [Carga de localidades MDM](localidades-mdm.md), que lleva las localidades de Antel y sus códigos por sistema desde los archivos del equipo MDM, en dos etapas con un refresco de vistas entre ellas.

Las etapas no se encadenan solas: usted abre cada una, revisa su informe y recién entonces pasa a la siguiente.

## Cómo se usa

1. Complete la **Conexión** (servidor, puerto, base, usuario y contraseña) y pulse **Continuar a las etapas**. Se pide **una sola vez** y se usa en todas las etapas. Para cambiarla, use **Cambiar conexión**.
2. En **Etapas** elija una con **Abrir**. Cada etapa pide sus propias tablas cuando se abre, no antes.
3. En cada etapa recorra los pasos, haga primero **Analizar sin cargar** y revise el informe.
4. Si el informe es el esperado, haga la carga real.
5. Con **Volver a las etapas** regresa a la lista.

Los perfiles guardan el servidor, el puerto, la base y el usuario; **la contraseña nunca se guarda** y hay que escribirla en cada carga real. Las tablas que elige en una etapa se proponen de nuevo en las siguientes, y puede cambiarlas.

## Analizar sin cargar y carga real

Todas las etapas tienen los mismos dos botones en el paso **Revisar**:

| Botón | Qué hace |
|---|---|
| **Analizar sin cargar** | Hace todo el trabajo, cuenta y clasifica, y después revierte. No cambia ninguna tabla. Pide la contraseña. |
| Botón de carga (**Cargar ahora**, **Cargar localidades**, **Actualizar unidades territoriales** o **Actualizar padrones**, según la etapa) | Escribe los datos. Pide escribir de nuevo la contraseña. |

Conviene hacer siempre el análisis antes de la carga real: muestra qué se insertaría y qué cambiaría, sin tocar nada.

## Regla de oro: los ids no se tocan

Ninguna etapa reemplaza, borra ni renumera los ids de `carto.padron`, de las unidades territoriales ni de las localidades.

- Las filas nuevas toman su id de la secuencia de la tabla.
- Las actualizaciones nunca cambian el id.
- Las filas que existen en el destino pero no en el origen **solo se informan** en las etapas 1 a 3: nunca se borran. La etapa 4 es la única que elimina filas: los padrones que ya no están en el catastro y no tienen nada que los referencie.
- La etapa 4 inserta padrones nuevos, actualiza la geometría de los existentes y elimina esos padrones; nunca cambia sus ids.

Esto importa porque otras tablas y las URN dependen de esos ids.

## Descargar el informe

Cada informe tiene un botón **Descargar CSV** con los cambios que se hicieron en la base. Sirve como historial mensual. Vea [Descargar el informe](descargar-informe.md).

Si algo falla, vea [Solución de problemas](solucion-de-problemas.md).
