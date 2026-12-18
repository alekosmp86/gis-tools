/** True when a geometry has an SRID that PostGIS knows and that can be transformed. */
export const sridSupportedSql = (geometry: string): string =>
  `(ST_SRID(${geometry}) <> 0 AND EXISTS (SELECT 1 FROM spatial_ref_sys AS s WHERE s.srid = ST_SRID(${geometry})))`;

/** The source geometry as a MultiPolygon in the target SRID ($1), or NULL when its SRID cannot be transformed. */
export const targetShapeSql = (geometry: string, supported: string): string =>
  `CASE WHEN ${supported} THEN ST_Multi(ST_Transform(${geometry}, $1::integer)) END`;
