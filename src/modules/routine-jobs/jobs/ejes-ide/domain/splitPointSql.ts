import { cte, q } from "../../shared/sqlFragments";
import {
  ACCESS_POINT_COLUMN,
  ADDRESS_COLUMN,
  AMBIGUOUS_POINT_GAP_M,
  EJES_CANDIDATE_KIND,
  EJES_POINT_REASON,
  EJES_SRID,
  FAR_POINT_REPORT_M,
  REPLACEMENT_MAX_GROWTH_RATIO,
  REPLACEMENT_MIN_OLD_LENGTH_M,
  REPLACEMENT_PIECES,
  REPLACEMENT_POINT_MAX_EXTRA_DISTANCE_M,
  REVIEW_EXISTING_CANDIDATES_PER_POINT,
  REVIEW_EXISTING_SECTION_MAX_DISTANCE_M,
  REVIEW_POINTS_STORE_LIMIT,
  ROAD_SECTION_COLUMN,
} from "../constants";
import type { EjesLayouts } from "../types";
import { isPieceSql } from "./pieceSql";
import { col, countOf, scopedTable, table } from "./layoutSql";
import { MANUAL_CTE } from "./manualSplitSql";
import { canonicalTextSql } from "./stagingSql";

/** One row per point of a split: the old section, the point, its decision (`reason` null is automatic) and whether it is far. */
export const buildCreateSplitPointTableSql = (name: string): string =>
  `CREATE TEMP TABLE ${q(name)} (old_id bigint, old_ref text, point_id bigint, new_ref text, reason text, far boolean) ON COMMIT DROP`;

/** One row per (review point, existing section that stays) the load may move the point to: the old `reftramo`, the point and the section's `reftramo`. */
export const buildCreateSplitCandTableSql = (name: string): string =>
  `CREATE TEMP TABLE ${q(name)} (old_ref text, point_id bigint, new_ref text) ON COMMIT DROP`;

export interface SplitExistingSinks {
  splitCandidates: string;
}

const reasonLiteral = (reason: string): string => `'${reason}'`;

const candidateKindLiteral = (kind: string): string => `'${kind}'`;

/**
 * The points of every split, by `reftramo` only (the `road_section.id` links are counted by the split rows, not moved). A point goes to
 * its nearest piece of its split when the second nearest is at least AMBIGUOUS_POINT_GAP_M farther or when it has one candidate. A
 * replacement (one piece) sends every point to that piece, geometry or not, unless its old section is shorter than
 * REPLACEMENT_MIN_OLD_LENGTH_M or its piece is longer than REPLACEMENT_MAX_GROWTH_RATIO times the old section: then every point is a review
 * point. Other points are review points: the nearest piece is their
 * suggestion, and a point with no address geometry has none. The address geometry
 * is used only when it has the expected SRID; a point whose geometry does not is a point without geometry. Pieces are the pieces that
 * count under `isPieceSql`, the same set the split's `new_refs` holds. An automatic point is sent to review when its receiving piece is
 * more than REPLACEMENT_POINT_MAX_EXTRA_DISTANCE_M farther than its old section (the old section geometry is read once per old section).
 */
export function splitPointCtes(layouts: EjesLayouts): string[] {
  const access = (logical: string): string => `a.${col(layouts, "ACCESS_POINT", logical)}`;
  const address = (logical: string): string => `g.${col(layouts, "ADDRESS", logical)}`;
  const reference = canonicalTextSql(access(ACCESS_POINT_COLUMN.ROAD_SECTION));
  return [
    cte(
      "split_point_refs",
      `SELECT ${access(ACCESS_POINT_COLUMN.ID)} AS point_id, ${reference} AS ref FROM ${table(layouts, "ACCESS_POINT")} AS a WHERE ${reference} IN (SELECT s.ref FROM ${q("splits")} AS s JOIN ${q("cur_rows")} AS c ON c.ref = s.ref WHERE c.rows = 1)`
    ),
    cte(
      "split_points",
      [
        `SELECT s.id AS old_id, s.ref AS old_ref, r.point_id, CASE WHEN ST_SRID(${address(ADDRESS_COLUMN.GEOMETRY)}) = ${EJES_SRID} AND NOT ST_IsEmpty(${address(ADDRESS_COLUMN.GEOMETRY)}) THEN ${address(ADDRESS_COLUMN.GEOMETRY)} END AS geom`,
        `FROM ${q("split_point_refs")} AS r JOIN ${q("splits")} AS s ON s.ref = r.ref`,
        `LEFT JOIN ${table(layouts, "ADDRESS")} AS g ON ${address(ADDRESS_COLUMN.ID)} = r.point_id`,
      ].join(" ")
    ),
    cte(
      "split_piece_geo",
      [
        "SELECT DISTINCT ON (p.old_id, p.new_ref) p.old_id, p.new_ref, p.geom FROM (SELECT p.id AS old_id, p.new_ref, p.geom",
        `FROM ${q("piece_cover")} AS p WHERE ${isPieceSql("p.piece_covered", "p.len", "p.piece_len")} AND p.id NOT IN (SELECT m.id FROM ${q(MANUAL_CTE.COVER)} AS m)`,
        `UNION ALL SELECT m.id AS old_id, m.new_ref, m.geom FROM ${q(MANUAL_CTE.PIECES_ON_OLD)} AS m) AS p ORDER BY p.old_id, p.new_ref`,
      ].join(" ")
    ),
    cte(
      "split_point_dist",
      `SELECT sp.old_id, sp.point_id, pg.new_ref, ST_Distance(sp.geom, pg.geom) AS dist FROM ${q("split_points")} AS sp JOIN ${q("split_piece_geo")} AS pg ON pg.old_id = sp.old_id WHERE sp.geom IS NOT NULL`
    ),
    cte(
      "split_point_rank",
      `SELECT d.old_id, d.point_id, d.new_ref, d.dist, row_number() OVER (PARTITION BY d.old_id, d.point_id ORDER BY d.dist NULLS LAST, CAST(d.new_ref AS numeric)) AS rnk FROM ${q("split_point_dist")} AS d`
    ),
    cte(
      "split_point_pick",
      [
        "SELECT sp.old_id, sp.old_ref, sp.point_id, sp.geom IS NOT NULL AS has_geom,",
        "min(r.new_ref) FILTER (WHERE r.rnk = 1) AS near_ref, min(r.dist) FILTER (WHERE r.rnk = 1) AS near_dist, min(r.dist) FILTER (WHERE r.rnk = 2) AS second_dist",
        `FROM ${q("split_points")} AS sp LEFT JOIN ${q("split_point_rank")} AS r ON r.old_id = sp.old_id AND r.point_id = sp.point_id`,
        "GROUP BY sp.old_id, sp.old_ref, sp.point_id, sp.geom IS NOT NULL",
      ].join(" ")
    ),
    cte(
      "split_one_piece",
      `SELECT s.id AS old_id, s.new_refs[1] AS new_ref, (s.len >= ${REPLACEMENT_MIN_OLD_LENGTH_M} AND s.new_len <= ${REPLACEMENT_MAX_GROWTH_RATIO} * s.len) AS usual FROM ${q("splits")} AS s WHERE cardinality(s.new_refs) = ${REPLACEMENT_PIECES}`
    ),
    cte(
      "split_point_base",
      [
        "SELECT k.old_id, k.old_ref, k.point_id, k.near_dist, COALESCE(one.new_ref, k.near_ref) AS new_ref, CASE",
        `WHEN k.old_id IN (SELECT m.id FROM ${q(MANUAL_CTE.COVER)} AS m) AND (NOT k.has_geom OR k.near_ref IS NULL OR k.near_dist IS NULL) THEN ${reasonLiteral(EJES_POINT_REASON.NO_GEOMETRY)}`,
        `WHEN k.old_id IN (SELECT m.id FROM ${q(MANUAL_CTE.COVER)} AS m) THEN NULL`,
        "WHEN one.new_ref IS NOT NULL AND one.usual THEN NULL",
        `WHEN one.new_ref IS NOT NULL THEN ${reasonLiteral(EJES_POINT_REASON.AMBIGUOUS)}`,
        `WHEN NOT k.has_geom OR k.near_ref IS NULL OR k.near_dist IS NULL THEN ${reasonLiteral(EJES_POINT_REASON.NO_GEOMETRY)}`,
        `WHEN k.second_dist IS NOT NULL AND k.second_dist - k.near_dist < ${AMBIGUOUS_POINT_GAP_M} THEN ${reasonLiteral(EJES_POINT_REASON.AMBIGUOUS)}`,
        "END AS reason,",
        `COALESCE(k.near_dist > ${FAR_POINT_REPORT_M}, false) AS far`,
        `FROM ${q("split_point_pick")} AS k LEFT JOIN ${q("split_one_piece")} AS one ON one.old_id = k.old_id`,
      ].join(" ")
    ),
    cte(
      "split_point_old_dist",
      `SELECT b.old_id, b.point_id, ST_Distance(sp.geom, r.geometry) AS old_dist FROM ${q("split_point_base")} AS b JOIN ${q("split_points")} AS sp ON sp.old_id = b.old_id AND sp.point_id = b.point_id JOIN ${q("removed_rest")} AS r ON r.id = b.old_id WHERE b.reason IS NULL AND sp.geom IS NOT NULL`
    ),
    cte(
      "split_point_decided",
      [
        "SELECT b.old_id, b.old_ref, b.point_id, b.new_ref, CASE",
        `WHEN o.old_dist IS NOT NULL AND b.near_dist > o.old_dist + ${REPLACEMENT_POINT_MAX_EXTRA_DISTANCE_M} THEN ${reasonLiteral(EJES_POINT_REASON.AMBIGUOUS)}`,
        "ELSE b.reason END AS reason, b.far",
        `FROM ${q("split_point_base")} AS b LEFT JOIN ${q("split_point_old_dist")} AS o ON o.old_id = b.old_id AND o.point_id = b.point_id`,
      ].join(" ")
    ),
    cte(
      "split_existing_kept",
      [
        `SELECT c.id, c.ref FROM ${q("cur")} AS c WHERE c.ref IN (SELECT k.ref FROM ${q("copy_refs")} AS k)`,
        `AND c.id NOT IN (SELECT x.id FROM ${q("removed")} AS x)`,
        `AND c.ref IN (SELECT w.ref FROM ${q("cur_rows")} AS w WHERE w.rows = 1)`,
        `AND NOT EXISTS (SELECT 1 FROM ${q("classified")} AS m WHERE m.cur_id = c.id AND (m.street_changed OR m.geom_changed))`,
      ].join(" ")
    ),
    cte("split_existing_dist", existingDistSql(layouts)),
    cte("split_existing_refs", `SELECT x.old_id, array_agg(DISTINCT x.new_ref ORDER BY x.new_ref) AS refs FROM ${q("split_existing_dist")} AS x GROUP BY x.old_id`),
    cte(
      "split_stats",
      [
        "SELECT d.old_id, count(*) AS ref_points,",
        "count(*) FILTER (WHERE d.reason IS NULL) AS auto_points,",
        `count(*) FILTER (WHERE d.reason = ${reasonLiteral(EJES_POINT_REASON.AMBIGUOUS)}) AS review_points,`,
        `count(*) FILTER (WHERE d.reason = ${reasonLiteral(EJES_POINT_REASON.NO_GEOMETRY)}) AS no_geometry_points,`,
        "count(*) FILTER (WHERE d.far) AS far_points",
        `FROM ${q("split_point_decided")} AS d GROUP BY d.old_id`,
      ].join(" ")
    ),
  ];
}

/**
 * The existing sections that a review point of a split may also go to: the `REVIEW_EXISTING_CANDIDATES_PER_POINT` nearest sections within
 * `REVIEW_EXISTING_SECTION_MAX_DISTANCE_M` of an ambiguous point, on the street of its old section, that stay after the load and are not
 * one of the split's own pieces. The base table is read (not `cur`) so its spatial index applies.
 */
function existingDistSql(layouts: EjesLayouts): string {
  const road = (logical: string): string => `r.${col(layouts, "ROAD_SECTION", logical)}`;
  const reference = canonicalTextSql(road(ROAD_SECTION_COLUMN.REFTRAMO));
  return [
    `SELECT d.old_id, d.old_ref, d.point_id, x.ref AS new_ref, x.dist`,
    `FROM ${q("split_point_decided")} AS d JOIN ${q("split_points")} AS sp ON sp.old_id = d.old_id AND sp.point_id = d.point_id`,
    `JOIN ${q("splits")} AS s ON s.id = d.old_id`,
    `CROSS JOIN LATERAL (SELECT ${reference} AS ref, ST_Distance(sp.geom, ${road(ROAD_SECTION_COLUMN.GEOMETRY)}) AS dist`,
    `FROM ${scopedTable(layouts, "ROAD_SECTION")} AS r`,
    `WHERE ${road(ROAD_SECTION_COLUMN.ID)} IN (SELECT k.id FROM ${q("split_existing_kept")} AS k)`,
    `AND ST_DWithin(${road(ROAD_SECTION_COLUMN.GEOMETRY)}, sp.geom, ${REVIEW_EXISTING_SECTION_MAX_DISTANCE_M})`,
    `AND ${canonicalTextSql(road(ROAD_SECTION_COLUMN.CIRCULATION_WAY))} = s.idcalle`,
    `AND NOT EXISTS (SELECT 1 FROM ${q("split_piece_geo")} AS pg WHERE pg.old_id = d.old_id AND pg.new_ref = ${reference})`,
    `ORDER BY dist LIMIT ${REVIEW_EXISTING_CANDIDATES_PER_POINT}) AS x`,
    `WHERE d.reason = ${reasonLiteral(EJES_POINT_REASON.AMBIGUOUS)} AND sp.geom IS NOT NULL`,
  ].join(" ");
}

/** The data-modifying CTE that writes every decided point into the temp table the load reads (PostgreSQL runs it although nothing reads it). */
export const splitPointSinkCtes = (sinkTable: string): string[] => [
  cte(
    "split_point_sink",
    `INSERT INTO ${sinkTable} (old_id, old_ref, point_id, new_ref, reason, far) SELECT d.old_id, d.old_ref, d.point_id, d.new_ref, d.reason, d.far FROM ${q("split_point_decided")} AS d RETURNING 1`
  ),
];

/** The data-modifying CTE that writes the existing-section candidates of the review points into the temp table the load reads. */
export const splitExistingSinkCtes = (sinkTable: string): string[] => [
  cte(
    "split_existing_sink",
    `INSERT INTO ${sinkTable} (old_ref, point_id, new_ref) SELECT x.old_ref, x.point_id, x.new_ref FROM ${q("split_existing_dist")} AS x RETURNING 1`
  ),
];

/**
 * The review points of the dry run, kept for the review screen (EJS-6): each review point with its candidate pieces (distance in metres,
 * one decimal, nearest first). A split is stored whole or not at all: `review_fit` keeps the splits whose points fit in
 * REVIEW_POINTS_STORE_LIMIT in the order of their old section, so a split that does not fit is flagged incomplete.
 */
export const reviewPointCtes = (): string[] => [
  cte(
    "review_candidates",
    [
      `SELECT d.old_id, d.point_id, pg.new_ref, ST_Distance(sp.geom, pg.geom) AS dist, ${candidateKindLiteral(EJES_CANDIDATE_KIND.PIECE)} AS kind`,
      `FROM ${q("split_point_decided")} AS d JOIN ${q("split_points")} AS sp ON sp.old_id = d.old_id AND sp.point_id = d.point_id JOIN ${q("split_piece_geo")} AS pg ON pg.old_id = d.old_id`,
      "WHERE d.reason IS NOT NULL",
      "UNION ALL",
      `SELECT x.old_id, x.point_id, x.new_ref, x.dist, ${candidateKindLiteral(EJES_CANDIDATE_KIND.EXISTING)} AS kind FROM ${q("split_existing_dist")} AS x`,
    ].join(" ")
  ),
  cte(
    "review_ranked",
    `SELECT c.old_id, c.point_id, c.new_ref, c.dist, c.kind, row_number() OVER (PARTITION BY c.old_id, c.point_id ORDER BY c.dist NULLS LAST, CAST(c.new_ref AS numeric)) AS rnk FROM ${q("review_candidates")} AS c`
  ),
  cte(
    "review_list",
    [
      "SELECT r.old_id, r.point_id, min(r.new_ref) FILTER (WHERE r.rnk = 1) AS top_ref,",
      "json_agg(json_build_object('newRef', r.new_ref, 'distance', ROUND(r.dist::numeric, 1)::float8, 'kind', r.kind) ORDER BY r.rnk) AS candidates",
      `FROM ${q("review_ranked")} AS r GROUP BY r.old_id, r.point_id`,
    ].join(" ")
  ),
  cte(
    "review_rows",
    [
      "SELECT d.old_id, d.old_ref, d.point_id, d.reason, CASE",
      `WHEN d.reason = ${reasonLiteral(EJES_POINT_REASON.AMBIGUOUS)} AND sp.geom IS NOT NULL THEN COALESCE(l.top_ref, d.new_ref)`,
      "ELSE d.new_ref END AS suggested_ref,",
      "COALESCE(l.candidates, '[]'::json) AS candidates",
      `FROM ${q("split_point_decided")} AS d JOIN ${q("split_points")} AS sp ON sp.old_id = d.old_id AND sp.point_id = d.point_id`,
      `LEFT JOIN ${q("review_list")} AS l ON l.old_id = d.old_id AND l.point_id = d.point_id`,
      "WHERE d.reason IS NOT NULL",
    ].join(" ")
  ),
  cte("review_split", `SELECT r.old_id, count(*) AS n FROM ${q("review_rows")} AS r GROUP BY r.old_id`),
  cte(
    "review_fit",
    `SELECT x.old_id, sum(x.n) OVER (ORDER BY x.old_id) <= ${REVIEW_POINTS_STORE_LIMIT} AS fits FROM ${q("review_split")} AS x`
  ),
  cte(
    "review_stored",
    `SELECT r.old_id, r.old_ref, r.point_id, r.reason, r.suggested_ref, r.candidates FROM ${q("review_rows")} AS r JOIN ${q("review_fit")} AS f ON f.old_id = r.old_id WHERE f.fits`
  ),
];

/** The stored review points of the dry run, as one JSON array column of the analysis (not limited by the list limit). */
export const reviewPointsColumn = (): string =>
  [
    "COALESCE((SELECT json_agg(json_build_object('oldRef', s.old_ref, 'pointId', s.point_id::text, 'reason', s.reason,",
    "'suggestedRef', s.suggested_ref, 'candidates', s.candidates) ORDER BY s.old_ref, s.point_id)",
    `FROM ${q("review_stored")} AS s), '[]'::json) AS ${q("review_points")}`,
  ].join(" ");

/** The point counts of the report: all split points by `reftramo`, then by decision, and the far ones (informational). */
export const splitPointCountColumns = (): string[] => [
  `${countOf("split_point_decided")} AS "split_points"`,
  `${countOf("split_point_decided", "reason IS NULL")} AS "split_points_auto"`,
  `${countOf("split_point_decided", `reason = ${reasonLiteral(EJES_POINT_REASON.AMBIGUOUS)}`)} AS "split_points_review"`,
  `${countOf("split_point_decided", `reason = ${reasonLiteral(EJES_POINT_REASON.NO_GEOMETRY)}`)} AS "split_points_no_geometry"`,
  `${countOf("split_point_decided", "far")} AS "split_points_far"`,
];
