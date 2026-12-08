import { buildAnalyzeStatement } from "@/core/services/sqlStatements";
import { qualifiedName } from "../../actualizar-padron/domain/layouts";
import { q } from "../../shared/sqlFragments";
import type { CentrosColumnPlan, CentrosFinalLayout, CentrosStagingLayout, CentrosColumnPair } from "../types";

export const buildLockFinalSql = (final: CentrosFinalLayout): string =>
  `LOCK TABLE ${qualifiedName(final)} IN SHARE ROW EXCLUSIVE MODE`;

export const buildDeleteFinalSql = (final: CentrosFinalLayout): string =>
  `WITH "deleted" AS (DELETE FROM ${qualifiedName(final)} RETURNING 1) SELECT count(*) AS "deleted" FROM "deleted"`;

const sourceExpressionOf = (pair: CentrosColumnPair, srid: number): string =>
  pair.isGeometry ? `ST_Transform(s.${q(pair.source)}, ${srid})` : `s.${q(pair.source)}`;

export function buildInsertFromStagingSql(
  staging: CentrosStagingLayout,
  final: CentrosFinalLayout,
  plan: CentrosColumnPlan
): string {
  const targets = plan.pairs.map((pair) => q(pair.target)).join(", ");
  const sources = plan.pairs.map((pair) => sourceExpressionOf(pair, final.srid)).join(", ");
  return [
    `WITH "inserted" AS (INSERT INTO ${qualifiedName(final)} (${targets})`,
    `SELECT ${sources} FROM ${qualifiedName(staging.layout)} AS s RETURNING 1)`,
    `SELECT count(*) AS "inserted" FROM "inserted"`,
  ].join(" ");
}

export const buildAnalyzeFinalSql = (final: CentrosFinalLayout): string =>
  buildAnalyzeStatement(final.schema, final.table);

export {
  buildRevertHeadSql,
  buildRevertInsertHead,
  buildRevertPageSql,
  REVERT_TAIL_SQL,
  revertColumnsOf,
} from "../../shared/revertSql";
