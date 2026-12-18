# Routine jobs: "Carga de localidades MDM" (LM-1 to LM-32)

> Stage `unmapped` (LM-4 roles, LM-14 to LM-18, LM-29 to LM-31 as to the table) is superseded by `ROUTINE_JOBS_LOCALIDADES_MDM_GEOMETRIA_SPEC.md`; the picker (LM-25 to LM-32) is kept and retargeted there (LG-13). Stage `catalog` (LM-6 to LM-13) still applies.

Ticket CGEO-2264. Replaces a manual Kettle + SQL flow (`C:\Alekos\Tasks\CGEO-2264\`: `Import_Locality_CatalogoMDM.ktr`, `Pasaje_Locality_CatalogoMDM_bdj_carto.ktr`, `Insert_Locality_NuevaNoOficialCorreoMDM_bdj_carto.ktr`, `MapeoLocalidadesMDM.sql`). The SQL script is stale; the DB objects below are the truth.

## Context

Antel's MDM team sends two spreadsheets per version (`LocalityCatalog-vX.Y.xls`, `LocalityMapping-vX.Y.xls`, legacy BIFF `.xls`). They define the Antel localities (`carto.locality_mdm`, 539 rows in dev, primary key `code`) and the code each system (ACM, TLK, TINCO) uses for them.

Facts read from the v1.31 files and dev (not rules):
- Catalog: 1 sheet, columns `code | name | isoCode`, 539 distinct codes, `isoCode` = first 2 letters of `code`.
- Mapping: 1 sheet, columns `code | system | systemCode`, 1611 rows, 537 codes, systems `ACM` (numeric cell, so Kettle read `12.0`; old flow stripped `.0`), `TLK`, `TINCO` (text, empty for 76 codes). No duplicated code+system. Two catalog codes (`MAPSS`, `ROSIP`) have no mapping at all.
- Dev tables: `bdj_carto.antel_locality_mdm` (staging, PK `code`, same columns as `carto.locality_mdm` plus `fuente`, minus `geometry`; it has its own `locality_mdm_id` serial (`antel_locality_mdm_id_seq`) that the staging INSERT leaves to its default, so `USAGE` on that sequence is required), `carto.locality_mdm` (PK `code`, has an unused `geometry` column), `bdj_carto.locality_mdm_sin_mapeo`, materialized views `bdj_carto.mv_localidad_mdm_con_geometria_full`, `bdj_carto.mv_localidad_mdm_con_geometria_no_oficial`, `bdj_carto.mv_locality_mdm_unificada` (UNION of full, no_oficial and sin_mapeo, unique index on `code`), `carto.mv_locality_mdm_full`.
- `name_alias` is derived: `TRANSLATE(UPPER(name),'ÁÉÍÓÚ','AEIOU')`; `iso_code` is `LEFT(code,2)`.
- `locality_mdm_sin_mapeo` holds localities with no geometry in the two first views. Its `localidad_codigo_cnv` is a human choice (e.g. `ARPSA` -> `ARSRA`); geometry comes from `carto.mv_territorial_unit_full` (`ut_iso_code = localidad_codigo_cnv`, `tut_name = 'LOCALIDAD CENSAL'`, `fuente_geometria = ft_name`) first, then `bdj_carto.correo_localidades_no_oficial` (`codloc_cor = localidad_codigo_cnv`, `fuente_geometria = fuente`, geometry `the_geom`).
- Project convention: the tool never runs `REFRESH MATERIALIZED VIEW`; it shows the statement for the user or their DBA (`jobs/shared/refreshSuggestion.ts`).

## Decisions (user, 2026-12-14)

1. A code whose name changed is updated (name, alias), and listed in the report as a rename.
2. A code in the database that is not in the new files is kept and reported, never deleted.
3. The job adds new unmapped localities to `locality_mdm_sin_mapeo` and fills geometry where `localidad_codigo_cnv` is set; the user chooses that code in the job (decision 5).
4. The `.xls` files are read by a new parsing library (SheetJS `xlsx`, from the SheetJS CDN tarball: the npm registry copy is old and has known vulnerabilities). The browser parses the files and sends rows as JSON.

## Decisions (user, 2026-12-16)

5. The user chooses `localidad_codigo_cnv` in the job, on the Revisar step, without running SQL. Nothing is preselected.
6. A map preview shows the shape of a candidate before it is chosen.
7. Only rows without a code are offered. A code already set is never changed by the job.

## Job, stages, endpoints

- LM-1: A job `localidades-mdm`, title "Carga de localidades MDM", is its own card in Trabajos de rutina with a one-sentence description and its own wizard (same "Volver a la lista" behaviour as the other jobs).
- LM-2: Endpoints `POST localidades-mdm/start` and `GET localidades-mdm/status` (in `module.routes.json`, routes regenerated with `npm run modules:routes`), following the other jobs: connection in the body, table roles, polled `jobId`, one running job per target, Spanish errors, the password never logged or returned.
- LM-3: The request carries `stage` (`catalog` or `unmapped`) and `dryRun`. `dryRun: true` analyses and writes nothing; `dryRun: false` applies. The job has two stages because the materialized views must be refreshed (by the user) between them:
  - Stage `catalog` (LM-6 to LM-13): files -> staging -> `carto.locality_mdm`.
  - Stage `unmapped` (LM-14 to LM-18): after the user refreshed `mv_localidad_mdm_con_geometria_full` and `..._no_oficial`, maintains `locality_mdm_sin_mapeo`.

## Tables

- LM-4: Table roles (schema and table editable):

| Role | Default | Access | Stage |
|---|---|---|---|
| MDM staging | `bdj_carto.antel_locality_mdm` | write | catalog |
| MDM final | `carto.locality_mdm` | write | catalog, unmapped (read) |
| Sin mapeo | `bdj_carto.locality_mdm_sin_mapeo` | write | unmapped |
| View con geometría oficial | `bdj_carto.mv_localidad_mdm_con_geometria_full` | read | unmapped |
| View con geometría no oficial | `bdj_carto.mv_localidad_mdm_con_geometria_no_oficial` | read | unmapped |
| Unidades territoriales | `carto.mv_territorial_unit_full` | read | unmapped |
| Localidades Correo (superseded, LG-23) | `bdj_carto.correo_localidades_no_oficial` | read | unmapped |
| Vista unificada | `bdj_carto.mv_locality_mdm_unificada` | refresh text only | unmapped |
| Vista final | `carto.mv_locality_mdm_full` | refresh text only | unmapped |

- LM-5: Table, column and SRID resolution and privileges follow the shared helpers of `jobs/shared` (required columns per role = only the columns the SQL uses; `SELECT` on read roles; on written tables exactly the privileges of the statements the job runs, plus `USAGE` on serial sequences it relies on; in a dry run missing write privileges are information, in a real run blockers). Roles must be different tables. Column lists come from the database, never hardcoded beyond the required logical columns.

## Stage `catalog`

- LM-6: Input: two row sets parsed in the browser from the `.xls`/`.xlsx` files (catalog: `code`, `name`, `isoCode`; mapping: `code`, `system`, `systemCode`), sent in the JSON body, plus the file names (shown in the report). A wrong or missing header is a Spanish error before the request is sent. Cell values are trimmed of ASCII whitespace only (a trailing no-break space in the source is data, as in dev); empty becomes NULL; a numeric `systemCode` is stringified as an integer (`12.0` -> `12`).
- LM-7: Normalisation in one pure function: `iso_code = LEFT(code,2)`, `name_alias = TRANSLATE(UPPER(name),'ÁÉÍÓÚ','AEIOU')` (exactly this, accents beyond those five are kept), system codes pivoted per `code` into `system_acm`/`system_code_acm`, `system_tlk`/`system_code_tlk`, `system_tinco`/`system_code_tinco` (the system name column holds the literal system names `ACM`, `TLK`, `TINCO`).
- LM-8: Blockers (nothing written): empty catalog; duplicate catalog code; code not 5 characters; a value longer than its column (`name` 250, system names 10, system codes 3, from the database column length); an unknown `system` value; a duplicate (code, system) in the mapping; a mapping code not in the catalog (listed); an empty `name` (listed). Header checks run in the browser and again on the server. Warnings: catalog codes without any mapping (listed), `isoCode` different from `LEFT(code,2)` (listed; `LEFT(code,2)` wins).
- LM-9: Analysis against `carto.locality_mdm` by `code`, null-safe comparison: new codes, changed codes (with which columns changed), unchanged codes, renamed codes (old name -> new name, listed), codes in the database absent from the files (kept, listed). Counts plus listed samples (limits from `jobs/shared/limits.ts`). Banner "Análisis: no se modificó ninguna tabla."
- LM-10: The real run needs the password and the Revisar summary, with a confirmation checkbox (the staging table is replaced and the final table is inserted and updated).
- LM-11: Before the first write the job writes a gzip revert SQL file with the previous state of the rows it will touch (all of staging, the changed rows of final) and a `DELETE` of the codes it inserts into final (written to the file only, never run by the job), registered and shown in the result, as actualizar-padron.
- LM-12: One transaction: replace staging (`DELETE` then `INSERT`, never `TRUNCATE`); insert new codes into final (`date_alta` and `date_update` = today); update changed codes (name, alias, iso code, system codes, `date_update` = today; `date_alta` and `geometry` untouched). Unchanged rows are not touched. Inserted + updated counts must equal the analysis; otherwise rollback. A failed COMMIT is reported as outcome unknown. `ANALYZE` on both tables afterwards.
- LM-13: Result: counts, renames, absent codes, warnings, and "Siguiente paso sugerido": the `REFRESH MATERIALIZED VIEW` statements for `mv_localidad_mdm_con_geometria_full` then `mv_localidad_mdm_con_geometria_no_oficial` (text only), then run stage "Sin mapeo".

## Stage `unmapped`

- LM-14: Analysis (read-only): (a) codes of final that are in neither view and not yet in `locality_mdm_sin_mapeo` ("nuevas sin mapeo"); (b) duplicated `code` in `sin_mapeo` (no primary key; a blocker listing the codes) and `sin_mapeo` rows whose code is now in either view (they would duplicate the code in `mv_locality_mdm_unificada`, whose unique index would make its refresh fail): a blocker for the real run, listed, never deleted by the job; (c) `sin_mapeo` rows whose code is not in final (information, listed); (d) `sin_mapeo` rows with `localidad_codigo_cnv` set and no geometry, split by where the geometry would come from (INE units, Correo, none found); (e) rows still without geometry and without `localidad_codigo_cnv` ("necesitan que alguien elija el código", listed). Banner as LM-9.
- LM-15: The real run needs the password, the Revisar summary and a confirmation checkbox, and stops with the blockers of LM-14(b) before any write.
- LM-16: Before the first write, gzip revert SQL that restores the `sin_mapeo` rows the run fills and deletes the codes it inserts (written to the file only), registered and shown (LM-11). It is not a whole-table dump, so manual `localidad_codigo_cnv` choices made after the run survive a revert.
- LM-17: One transaction: insert (a) into `sin_mapeo` copying `locality_mdm_id, code, name, iso_code, name_alias`, system columns and dates from final, with `localidad_codigo_cnv`, `fuente_geometria` and `geometry` NULL; then for (d) set `geometry` and `fuente_geometria` only where `geometry IS NULL`: INE units first (`fuente_geometria = ft_name`), Correo only for rows INE did not fill (`fuente_geometria = fuente`); several candidates for one code are broken deterministically (`ORDER BY` source name, then id). The geometry is transformed to the SRID of the `sin_mapeo.geometry` typmod (`ST_Transform`), never a literal; no SRID is a blocker; the source SRID check covers only the rows that can match. An existing geometry or `fuente_geometria` is never overwritten. Counts must equal the analysis; otherwise rollback. `ANALYZE` afterwards.
- LM-18: Result: counts per source, rows still needing a manual `localidad_codigo_cnv`, and "Siguiente paso sugerido": refresh `bdj_carto.mv_locality_mdm_unificada`, then `carto.mv_locality_mdm_full` (text only).

## Choosing the code (stage `unmapped`)

- LM-25: Eligible rows: `sin_mapeo` rows with `geometry` NULL and `localidad_codigo_cnv` NULL, plus the codes this run is about to insert (LM-14a). The analysis lists them all (not capped by the sample limits) with code and name.
- LM-26: Endpoint `POST localidades-mdm/candidates` (read-only, connection and tables in the body) returns every place that has a shape: `{source, id, code, name, department}`. Source is INE (`tut_name = 'LOCALIDAD CENSAL'`, id `ut_id`, department `vmcp_name_dpto`) or Correo (`correo_localidades_no_oficial`, id `id`, department `depto`). Nothing is deduplicated: places sharing a code are all listed, told apart by source, name and department. An entry is identified by `(source, id)`. [Superseded as to Correo by LG-23 (GEOMETRIA spec): the picker offers INE units only; Correo shapes enter through the shapefile.]
- LM-27: Endpoint `POST localidades-mdm/candidate-geometry` (read-only) returns the entry `(source, id)` as GeoJSON in WGS84; an unknown entry is a Spanish error.
- LM-28: The selectors appear as soon as Revisar of stage unmapped is opened, without running Analizar first: the candidates response also carries the eligible rows of LM-25, read with the same rule. On Revisar each eligible row has a searchable selector over the candidates (by name, code or department). Suggestions come first: candidates whose name shares a word of 4 or more letters with the locality name, ignoring case and accents, ranked by shared words and then by name (pure function). Nothing is preselected and a row may be left empty. A chosen candidate can be seen on a map, reusing the shared routine-jobs map view. Choices survive moving between steps and are cleared when the connection, tables or stage change.
- LM-29: The real run request carries `choices: [{code, source, id}]` (stage `unmapped` only). Inside the transaction each choice is checked: the row is eligible (LM-25), appears once, and the entry exists (LM-26). Any failure is a blocker listing the codes and nothing is written.
- LM-30: In the same transaction, after the insert of LM-17 and before its fill, each chosen row, where `localidad_codigo_cnv IS NULL`, gets `localidad_codigo_cnv` (the entry's code), `localidad_nombre_cnv` (its name), and `geometry` and `fuente_geometria` from exactly that entry (transformed and named as in LM-17). The INE-first order of LM-17 applies only to rows whose code was already set. The updated count must equal the number of choices.
- LM-31: The revert file (LM-16) also restores `localidad_codigo_cnv`, `localidad_nombre_cnv`, `geometry` and `fuente_geometria` of the chosen rows. Privileges (LM-5) include `UPDATE` on the two code columns, required only when choices are sent.
- LM-32: The result lists each choice applied (locality, chosen code, name, source) and the rows still without a code.

## Wizard

- LM-19: Steps Conexión, Archivos (stage `catalog` only: two file pickers, row counts and header validation shown), Tablas (shared `TableSelector`, roles of the chosen stage), Revisar and Resultado, on the shared orchestrator. A first choice on Conexión picks the stage with the explanation of LM-3. "Analizar" is optional; the real run is enabled with the password typed again and the confirmation checked, and re-validates blockers inside its transaction. State, steps and run store live beside the other jobs' (`ui/localidades-mdm/localidadesMdmWizardState.ts`, `ui/localidades-mdm/localidadesMdmWizardSteps.ts`, `ui/shared/localidadesMdmRunStore.ts`).
- LM-20: The Archivos step explains where the files come from (MDM team), accepts `.xls` and `.xlsx`, and loads the parsing library lazily (dynamic import) so other pages do not pay for it.
- LM-21: Report sections for each stage (counts, lists capped at the shared limits with CSV download of long lists where the other reports offer it), all UI text in Spanish, Lucide icons only, no inline styles, modular CSS.

## Documentation and tests

- LM-22: Wiki page `localidades-mdm.md` with a line in its index: the two stages, the refresh order, what is never touched (deletions, existing geometry, `localidad_codigo_cnv` values already set), and how to choose a code on Revisar.
- LM-23: A handful of unit tests per project standards (`keep-tests-minimal`): normalisation and pivot (including `12.0`, empty values, accents), blockers, change classification and renames, the stage-2 classification, request parsing, wizard state; the replace/insert/update and rollback SQL on PGlite where PostGIS is not needed. The wiki content test keeps passing.
- LM-24: Dev dry run on `bdj_carto` / `carto` with the v1.31 files must report zero new, zero changed (the dev data is v1.31) and the two absent-mapping codes `MAPSS`, `ROSIP` as warnings. Never run a real apply against any database from the agents.

## Out of scope

- Running `REFRESH MATERIALIZED VIEW`, creating or altering tables or views, deleting rows anywhere.
- Changing a `localidad_codigo_cnv` that is already set, choosing `localidad_catastral_codigo_legado`, or choosing a code automatically.
- Populating `carto.locality_mdm.geometry`.
- Scheduling or receiving the files automatically.

## Acceptance criteria count

LM-1 to LM-32 (32 criteria).
