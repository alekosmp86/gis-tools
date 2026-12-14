# routine-jobs — anatomy of a job and how to add one

One job: the monthly carto data jobs (padrones, ejes, localidades, centros, plan FTTH). Each is a card with stages, a dry run, a real run and a revert file.

## Layout (per job `<id>`)
- `jobs/<id>/{constants,types}.ts`, `domain/` (pure SQL builders and mapping), `services/` (runs, DB, files)
- `jobs/shared/` — `revertBackup`, `targetPreflight`, `refreshSuggestion`, `transaction`, `limits`, `geometryCompare`
- `api/<id>Handlers.ts`, `api/<id>RequestParsing.ts`; endpoints only in `module.routes.json`
- `ui/<id>/`, `ui/dashboard/jobs.ts` (the card), `wiki/<id>.md`
- Spec: `docs/specifications/ROUTINE_JOBS_<JOB>_SPEC.md`; tests: `tests/unit/modules/routine-jobs/<id>/`

## Process (new job)
1. Spec first (`docs/specifications/CONTEXT.md`). Copy the closest existing job, the reference being `jobs/localidades-mdm/`.
2. Run `npm run modules:routes` after editing `module.routes.json`; never edit `src/app/api/m/**`.
3. One transaction, dry run default, gzip revert file, no `REFRESH MATERIALIZED VIEW` (show the text to the DBA), no TRUNCATE, no DELETE from `carto.access_point`.
4. Modules never import other modules; only `core` and `ui-kit`.

## Outputs
Job folder, API, UI card, wiki page, spec, a handful of tests.

## Check
Gauntlet in `CONTEXT.md` (repo root), then dry run on dev, then preprod before prod.
