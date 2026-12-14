# docs — shelves and where a new doc goes

One job: say which shelf holds which kind of document. `docs/README.md` is the index and must list every new issue doc.

## Shelves
- `specifications/` — one spec per feature, numbered criteria (`specifications/CONTEXT.md`).
- `tools/` — one doc per tool or module, user-facing behaviour.
- `issues/` — one file per addressed bug: Problem, Root cause, Solution, Code, Verification. Name `ISSUE_NNN_NAME.md`.
- `database/` — PostGIS and SQL reference.
- `map/` — map canvas notes.

## Process
1. New bug fixed: add `issues/ISSUE_NNN_*.md`, then one line in `README.md`.
2. New feature: spec first, then the tool doc.
3. One home per fact: link, never copy.

## Check
`python -I _tools/links.py` from the repo root: every link in `docs/` resolves.
