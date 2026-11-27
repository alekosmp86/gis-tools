# ejes-ide: manual splits across department borders — plan (DRAFT, not approved)

## Problem

A manual split of a section on a department border (e.g. old 961003 → new 1041119 + 1041120, Tacuarembó/Rivera) is ignored with `piece_unavailable`, although both pieces are valid in the data. Observed on dev and preprod; the data is identical in both.

Causes found:

1. **Department scope.** `scopedLayoutsOf` (`services/resolveLayouts.ts`) keeps a `reftramo` in scope only if the centre of its bounding box is inside the department polygon. 1041120's centre is in Rivera, so a Tacuarembó run never sees it: it is not in `stg`, not in `new_sections`, not in `new_rest`.
2. **Pieces must be new.** `manual_available` joins `new_rest` and `single_copy_refs`. A piece already in `carto.road_section` is never available, so the outcome depends on which department was loaded first.
3. **The modal offers what the analysis rejects.** `candidateSectionsSql` (`domain/geometryMap.ts`) offers staging sections near the old one whose `reftramo` is not in carto. It ignores the department scope, renumber pairs (held/skipped/dropped), the single-copy rule and the geometry-variant rule. The failure shows only after Analizar, as a count.

Constraint from the user: results must not depend on the order departments are loaded (triangle cases of three departments).

## Principle

The result of resolving a section depends only on that section's current state (in carto or not), never on the run order or on the department filter.

## Changes

### 1. Scope: a manual split pulls its own sections in

- The department scope (`scopedLayoutsOf`) also includes every `oldRef` and `newRef` of `accepted.manualSplits` (both staging and road section).
- Nothing else about the scope changes. Without manual splits the scope is identical to today.
- Open: `resolveLayouts` must receive the manual split refs. They are in the start request (`accepted.manualSplits`); check how `EjesParams` carries them.

### 2. A piece may be new or already in carto

For each listed piece of a manual group, state is one of:

| State | Rule |
|---|---|
| Not in carto, in staging, one kept copy | Available as today. The load inserts it. |
| In carto, staging geometry equals carto geometry | Available, **existing**. The load does not insert it; the old section's points move to the existing road section. |
| In carto, geometry differs | Group ignored, new reason `piece_changed`. |
| Renumber pair held / skipped / dropped, several copies, geometry variant | Not available (unchanged), reason `piece_unavailable`. |

The shape comparison reuses `geometriesDifferSql` (already used by `classified.geom_changed`).

### 3. One availability rule for modal and analysis

- Extract "can this section be a piece of a manual split" into one SQL fragment used by both `manualSplitCtes` (analysis/load) and `candidateSectionsSql` (modal).
- The modal returns every nearby candidate with an availability flag and a reason (`renumbered`, `several_copies`, `geometry_variant`, `changed_in_carto`). The UI shows unavailable candidates disabled with the reason, or hides them (decide in review).
- A candidate in `new_rest` or an existing identical one is selectable.

### 4. Reporting

- `EjesManualSplitIgnored.reason` gains `piece_changed`; the UI banner text (`IGNORED_REASON_TEXT` in `ejesIdeWizardState.ts`) gets one more line. The banner already lists each ignored ref with its reason.
- Include in the ignored entry the `newRef`s that failed, so the message names the piece, not only the old section.

## Load side (read, confirmed)

- **Points move by `reftramo`, not by road-section id.** `buildMoveSplitPointsSql` sets `access_point.id_road_section` to `new_ref` (the piece's `reftramo`), guarded by the old value. An existing piece needs no special handling here.
- **Existing pieces are already a normal case of the load.** `ej_exist` + `ej_pair` pair every kept copy with the existing road section of the same `reftramo`; a paired copy is updated (a no-op when nothing changed), only an unpaired copy is inserted (`ej_new`). So "insert if new, skip if existing" needs no new load code, only that the piece reaches `ej_copy`.
- **The piece's street** for the moved points comes from `ej_copy` (`min(c.idcalle)` of the piece's copy), falling back to the point's own street. With the scope change the copy exists, so the street is right.
- **Revert** restores each moved point by id from `old_value`/`old_way` and deletes only what the run inserted (`ej_new`). An existing piece was not inserted by the run, so it is not deleted. No change needed.
- **`splitGroupsSql` hold** requires exactly one copy per piece (`copies = 1` from `ej_copy`). Out of the scope today the piece has zero copies, which is a second reason for the failure; the scope change fixes it too.

So the only analysis change for "existing piece" is in `manual_available`: it joins `new_rest`; it must accept `new_rest` **or** an in-scope section that exists in carto with an unchanged geometry (`classified`: not `is_new`, not `geom_changed`, not held by a renumber pair). The load follows without edits.

**Side effect to accept:** adding a manual split's refs to the scope also makes its border pieces ordinary new sections of that run, so they are inserted even if the split itself is later ignored or not accepted. Same outcome as loading that department's neighbour later.

## Not in scope

- Automatic (non-manual) splits, merges, plain removals: unchanged.
- The department filter for everything else: unchanged.
- Duplicating a border section per department: rejected (copies break `single_copy_refs`, scope is by geometry, and the load keys road sections by `reftramo_ideuy`).

## Tests (one per behaviour)

1. Scope includes the refs of a manual split: border piece out of the department polygon is available.
2. Piece new in staging, in scope by manual split → group applies, load inserts it.
3. Piece already in carto, same geometry → group applies, no insert, points move.
4. Piece already in carto, different geometry → ignored with `piece_changed`.
5. Piece in a held renumber pair → still `piece_unavailable`.
6. Modal candidates: the same section is flagged unavailable with the same reason the analysis gives (contract test over one fixture).
7. Order independence: load A then B, and B then A, on a border fixture give the same final tables.
8. Revert of a load that used an existing piece leaves the piece in place.

## Order of work

1. ~~Read the load side and confirm feasibility~~ (done, see above).
2. Single availability fragment + modal flags (no behaviour change for valid cases).
3. Scope change.
4. Existing-piece handling in analysis and load.
5. Reporting texts.
6. Targeted tests per step; one full gauntlet at the end.

## Open questions

1. Unavailable candidates in the modal: hidden or shown disabled with the reason?
2. The other four ignored refs in Tacuarembó (644826, 644827, 644828, 644869): same border cause? Not checked.
3. Should an existing piece also be accepted if its geometry differs by less than a tolerance? Default: exact match with the existing geometry comparison.
