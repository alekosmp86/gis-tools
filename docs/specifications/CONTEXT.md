# specifications — one spec per feature

One job: hold the acceptance criteria that tests and `traceability-reviewer` trace to.

## Process
1. Name `<AREA>_<FEATURE>_SPEC.md`. Routine jobs: `ROUTINE_JOBS_<JOB>_SPEC.md`.
2. Sections: Context (facts, not rules), Decisions (user, dated), numbered criteria `XX-n` (a short prefix per spec, e.g. `LM-1`).
3. Each criterion is testable in one sentence and names its endpoint or file.
4. Spec changes after review are edited in place, not appended.

## Outputs
The spec file; `docs/README.md` needs no entry for specs.

## Check
User approves before implementation. At review, every `XX-n` is traced to a test or a code line (`traceability-reviewer`).
