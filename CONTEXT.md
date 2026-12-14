# Delivery pipeline — spec to promoted commit

One job: take a feature, fix or refactor from spec to a fast-forward on `main`. Each step ends at a check; a fail stops the run there.

## Stages
1. **Spec** — `docs/specifications/<AREA>_SPEC.md` with numbered criteria. Contract: `docs/specifications/CONTEXT.md`. Check: user approves.
2. **Plan** — orchestrator reads `.claude/ai-toolkit/context/` and `.claude/baseline.json`, state per `.agents/rules/model_delegation.md`. Check: user approves.
3. **Branch** — `git switch main && git switch -c <type>/<topic>` (`.agents/rules/testing_branch_workflow.md`). Check: `git status` clean first.
4. **Implement** — `implementer` (code) then `test-writer` (tests), separate runs. Rules: `.agents/rules/coding_guidelines.md`, `module_authoring.md`, `testing_standards.md`. Check: step 5.
5. **Gauntlet** — run from the repo root, in this order: `npm run modules:routes:check`, `npm run lint`, `npm test`, `npm run build`, `npm run doctor`, `npm run fallow`. Check: all green or exception in `.claude/baseline.json`.
6. **Review** — `code-reviewer` brief per `.agents/rules/code_review_standards.md`, plus `traceability-reviewer` (read-only). Check: no BLOCKER or MAJOR open.
7. **Promote** — only on the user's word: `git merge --ff-only`, then push. Check: user.

## Inputs
- Reference (every run): `AGENTS.md`, `.agents/rules/model_delegation.md`, `.agents/rules/testing_branch_workflow.md`
- Do NOT load: `docs/issues/`, all other specs, `node_modules`.

## Outputs
Merged branch, issue doc in `docs/issues/` if a bug, index line in `docs/README.md`.

## Check
A person, at stages 1, 2 and 7. Stages 5 and 6 are scripted or agent-run with real output pasted.
