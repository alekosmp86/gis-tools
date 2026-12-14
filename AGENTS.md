# gis-tools — Entry

Next.js modular monolith for GIS data tools (Spanish UI, English dev chat). Source: `src/` (`core`, `ui-kit`, `modules/<id>`). Docs: `docs/README.md`. This file only routes; rules live in `.agents/rules/`.

## Go to

| Task | Read |
|---|---|
| Plan or delegate a feature (who does what, severity, state) | `.agents/rules/model_delegation.md` |
| Branch, gauntlet, promote to `main` | `.agents/rules/testing_branch_workflow.md` |
| Write production code (types, enums, CSS, naming, Spanish UI, issue docs) | `.agents/rules/coding_guidelines.md` |
| Add or change a module / endpoint | `.agents/rules/module_authoring.md`, reference `src/modules/cartography-watcher/` |
| Write tests | `.agents/rules/testing_standards.md` |
| Review a diff | `.agents/rules/code_review_standards.md` |
| Where is X / how do modules connect | `.agents/rules/architecture_navigation.md` (`npm run graph`) |
| Routine job (padrones, ejes, localidades...) | `src/modules/routine-jobs/CONTEXT.md`, then its spec in `docs/specifications/` |
| Spec, issue, tool or DB doc | `docs/CONTEXT.md` |
| `npm` not found | `.agents/rules/portable_node.md` |
| Commands, structure, glossary, baseline | `.claude/ai-toolkit/context/`, `.claude/baseline.json` |

## Never

- `git commit`, merge or push without the user's explicit word. One branch per topic from `main`.
- The orchestrator implements non-trivial code or runs the gauntlet: delegate (`implementer`, `test-writer`, reviewer).
- Weaken a test or gate to pass it; fix the code.
- Import across layers (`core` / `ui-kit` / one module), or hand-edit `src/app/api/m/**` (run `npm run modules:routes`).
- Finish code changes without `modules:routes:check`, `lint`, `test`, `build`, `doctor`, `fallow` green.

Delivery pipeline and its checks: `CONTEXT.md`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
