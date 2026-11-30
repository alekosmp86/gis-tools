import { cte, literal, q } from "../../shared/sqlFragments";
import { MANUAL_SPLIT_REASON, MANUAL_SPLITS_CTE, PIECE_COVER_TOLERANCE_M } from "../constants";
import type { EjesManualSplit } from "../types";
import { countOf, listOf } from "./layoutSql";

/** The CTEs a manual split reads or writes (see `manualSplitCtes`). `COVER` feeds the splits; `PIECES_ON_OLD` feeds the split points too. */
export const MANUAL_CTE = {
  OLD: "manual_old",
  AVAILABLE: "manual_available",
  GROUPS: "manual_groups",
  PIECES: "manual_pieces",
  PIECES_ON_OLD: "manual_pieces_on_old",
  COVER: "manual_cover",
} as const;

const EMPTY_MANUAL_SQL = "SELECT NULL::text AS old_ref, NULL::text AS new_ref WHERE false";

const manualRowSql = (group: EjesManualSplit): string[] =>
  group.newRefs.map((newRef) => `(${literal(group.oldRef)}, ${literal(newRef)})`);

/** The manual splits as `manual_splits(old_ref, new_ref)`, one row per listed piece; an empty list gives no rows. */
export const manualSplitsValuesCte = (groups: readonly EjesManualSplit[]): string =>
  cte(
    MANUAL_SPLITS_CTE,
    groups.length === 0 ? EMPTY_MANUAL_SQL : `SELECT * FROM (VALUES ${groups.flatMap(manualRowSql).join(", ")}) AS v(old_ref, new_ref)`
  );

/**
 * The manual splits the analysis applies (EJS-22). A group applies when its old `reftramo` is a removed section that is not renumbered
 * (`removed_rest`) and every listed piece is available (`manual_available`: a new section in `new_rest`, or an unchanged one in carto; one
 * kept copy); otherwise the whole group is ignored (`manual_groups`), as `piece_changed` when a listed piece is in carto with another geometry. An applied group forces its old section to exactly its listed pieces: `manual_cover` is one row per such section, with
 * the lengths read from the geometries, and it replaces the automatic row of that section in `splits`. Every hold of the splits applies to it.
 */
export function manualSplitCtes(): string[] {
  const tolerance = PIECE_COVER_TOLERANCE_M;
  return [
    cte(
      MANUAL_CTE.OLD,
      `SELECT r.id, r.ref, r.idcalle, r.len, r.geometry FROM ${q("removed_rest")} AS r JOIN (SELECT DISTINCT m.old_ref FROM ${q(MANUAL_SPLITS_CTE)} AS m) AS g ON g.old_ref = r.ref WHERE r.len > 0`
    ),
    cte(
      MANUAL_CTE.AVAILABLE,
      [
        `SELECT m.old_ref, m.new_ref, n.geom FROM ${q(MANUAL_SPLITS_CTE)} AS m JOIN ${q("new_rest")} AS n ON n.ref = m.new_ref WHERE m.new_ref IN (SELECT k.ref FROM ${q("single_copy_refs")} AS k)`,
        "UNION ALL",
        `SELECT m.old_ref, m.new_ref, c.geom FROM ${q(MANUAL_SPLITS_CTE)} AS m JOIN ${q("classified")} AS c ON c.ref = m.new_ref WHERE m.new_ref IN (SELECT k.ref FROM ${q("single_copy_refs")} AS k) AND m.new_ref IN (SELECT w.ref FROM ${q("cur_rows")} AS w WHERE w.rows = 1)`,
        "AND NOT c.is_new AND NOT c.geom_changed",
      ].join(" ")
    ),
    cte(
      MANUAL_CTE.GROUPS,
      [
        "SELECT g.old_ref, (o.ref IS NOT NULL AND COALESCE(a.available, 0) = g.listed) AS valid, CASE",
        `WHEN o.ref IS NULL THEN '${MANUAL_SPLIT_REASON.NOT_REMOVED}'`,
        `WHEN COALESCE(a.available, 0) <> g.listed AND EXISTS (SELECT 1 FROM ${q(MANUAL_SPLITS_CTE)} AS m JOIN ${q("classified")} AS c ON c.ref = m.new_ref WHERE m.old_ref = g.old_ref AND NOT c.is_new AND c.geom_changed) THEN '${MANUAL_SPLIT_REASON.PIECE_CHANGED}'`,
        `WHEN COALESCE(a.available, 0) <> g.listed THEN '${MANUAL_SPLIT_REASON.PIECE_UNAVAILABLE}'`,
        "END AS reason",
        `FROM (SELECT m.old_ref, count(*) AS listed FROM ${q(MANUAL_SPLITS_CTE)} AS m GROUP BY m.old_ref) AS g`,
        `LEFT JOIN (SELECT v.old_ref, count(*) AS available FROM ${q(MANUAL_CTE.AVAILABLE)} AS v GROUP BY v.old_ref) AS a ON a.old_ref = g.old_ref`,
        `LEFT JOIN (SELECT DISTINCT x.ref FROM ${q(MANUAL_CTE.OLD)} AS x) AS o ON o.ref = g.old_ref`,
      ].join(" ")
    ),
    cte(
      MANUAL_CTE.PIECES,
      `SELECT v.old_ref, v.new_ref, v.geom FROM ${q(MANUAL_CTE.AVAILABLE)} AS v JOIN ${q(MANUAL_CTE.GROUPS)} AS g ON g.old_ref = v.old_ref WHERE g.valid`
    ),
    cte(
      MANUAL_CTE.PIECES_ON_OLD,
      `SELECT r.id, r.ref, r.idcalle, r.len, r.geometry, p.new_ref, p.geom FROM ${q(MANUAL_CTE.OLD)} AS r JOIN ${q(MANUAL_CTE.PIECES)} AS p ON p.old_ref = r.ref`
    ),
    cte(
      MANUAL_CTE.COVER,
      [
        "SELECT p.id, p.ref, p.idcalle, p.len, count(p.new_ref) AS new_count,",
        `ST_Length(ST_Intersection(p.geometry, ST_Buffer(ST_Collect(p.geom), ${tolerance}))) AS covered,`,
        "array_agg(p.new_ref ORDER BY p.new_ref) AS new_refs,",
        "ST_Length(ST_Union(p.geom)) AS new_len,",
        `ST_Length(ST_Difference(ST_Union(p.geom), ST_Buffer(p.geometry, ${tolerance}))) AS outside_len`,
        `FROM ${q(MANUAL_CTE.PIECES_ON_OLD)} AS p GROUP BY p.id, p.ref, p.idcalle, p.len, p.geometry`,
      ].join(" ")
    ),
  ];
}

/** The CTEs of the manual merges: `MEMBERS` are the manual covers that leave the splits, `MERGES` are their merge rows. */
export const MANUAL_MERGE_CTE = {
  MEMBERS: "manual_merge_members",
  PAIRS: "manual_merge_pairs",
  MERGES: "manual_merges",
} as const;

/**
 * Manual merges: when two or more applied manual groups each list exactly one piece and it is the same new section, they are not
 * replacements that share a piece but old sections that merge into it. `MEMBERS` are those old sections (they leave the splits and the
 * automatic merges), `MERGES` has one row per new section, with the columns of `merges`, so the accept, the holds and the load see a merge.
 */
export const manualMergeMembersCte = (): string =>
  cte(
    MANUAL_MERGE_CTE.MEMBERS,
    `SELECT m.id, m.new_refs[1] AS new_ref FROM ${q(MANUAL_CTE.COVER)} AS m WHERE m.new_count = 1 AND m.new_refs[1] IN (SELECT c.new_refs[1] FROM ${q(MANUAL_CTE.COVER)} AS c WHERE c.new_count = 1 GROUP BY c.new_refs[1] HAVING count(DISTINCT c.ref) >= 2)`
  );

/** The pair and merge rows of the manual merges; they read `ap`, so they come with the merges. */
export function manualMergeRowCtes(): string[] {
  const tolerance = PIECE_COVER_TOLERANCE_M;
  return [
    cte(
      MANUAL_MERGE_CTE.PAIRS,
      [
        "SELECT p.new_ref, p.idcalle, p.id, p.ref AS old_ref, p.len, p.geom AS new_geom, p.geometry AS old_geom,",
        `ST_Length(ST_Intersection(p.geometry, ST_Buffer(p.geom, ${tolerance}))) AS covered`,
        `FROM ${q(MANUAL_CTE.PIECES_ON_OLD)} AS p JOIN ${q(MANUAL_MERGE_CTE.MEMBERS)} AS m ON m.id = p.id`,
      ].join(" ")
    ),
    cte(
      MANUAL_MERGE_CTE.MERGES,
      [
        "SELECT p.new_ref, min(p.idcalle) AS idcalle, array_agg(p.old_ref ORDER BY p.old_ref) AS old_refs,",
        "sum(p.covered) / NULLIF(sum(p.len), 0) AS coverage, sum(p.len) AS old_len, ST_Length((array_agg(p.new_geom))[1]) AS new_len,",
        `ST_Length(ST_Difference((array_agg(p.new_geom))[1], ST_Buffer(ST_Collect(p.old_geom), ${tolerance}))) AS outside_len,`,
        `COALESCE(sum(ap.points), 0) + COALESCE(sum(apid.points), 0) AS points FROM ${q(MANUAL_MERGE_CTE.PAIRS)} AS p`,
        `LEFT JOIN ${q("ap")} AS ap ON ap.ref = p.old_ref LEFT JOIN ${q("ap")} AS apid ON apid.ref = p.id::text GROUP BY p.new_ref`,
      ].join(" ")
    ),
  ];
}

/** The applied-or-ignored counts of the manual splits (`manual_groups`). */
export const manualCountColumns = (): string[] => [
  `${countOf(MANUAL_CTE.GROUPS, "valid")} AS "manual_splits_applied"`,
  `${countOf(MANUAL_CTE.GROUPS, "NOT valid")} AS "manual_splits_ignored"`,
];

/** The ignored manual splits: the old `reftramo` and the reason, ordered by `reftramo`. */
export const manualIgnoredListColumn = (alias: string): string =>
  listOf(
    alias,
    "manual_splits_ignored_list",
    `SELECT g.old_ref AS "old_ref", g.reason AS "reason" FROM ${q(MANUAL_CTE.GROUPS)} AS g WHERE NOT g.valid ORDER BY g.old_ref`
  );
