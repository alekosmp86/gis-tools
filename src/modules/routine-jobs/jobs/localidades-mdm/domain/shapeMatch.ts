/** A GeoJSON polygon of the shapefile, in the SRID the upload declares. */
export interface ShapeGeometry {
  type: string;
  coordinates: unknown;
}

export interface ShapeFeatureRef {
  line: number;
  code: string | null;
  name: string | null;
  /** The department prefix attribute of the feature (its first two letters count), when the upload has one. */
  prefix: string | null;
  geometry: ShapeGeometry;
}

export const SHAPE_MATCH_CLASS = {
  FILL: "fill",
  UPDATE: "update",
  OFFICIAL: "official",
  UNMATCHED: "unmatched",
  AMBIGUOUS: "ambiguous",
} as const;

export type ShapeMatchClass = (typeof SHAPE_MATCH_CLASS)[keyof typeof SHAPE_MATCH_CLASS];

/** A locality as the shapefile matching reads it: its alias and what its shape already is. */
export interface ShapeLocality {
  code: string;
  nameAlias: string | null;
  hasShape: boolean;
  oficial: boolean;
  hasOfficialMatch: boolean;
}

export interface ShapeMatch {
  line: number;
  cls: ShapeMatchClass;
  code: string | null;
  featureCode: string | null;
  featureName: string | null;
  usable: boolean;
  /** True when this run already writes the locality from the rules, the fills or a choice. Set by the stage, not by the matcher. */
  clashes: boolean;
}

export interface ShapeMatchOptions {
  /** A code attribute was chosen: without a prefix attribute, name matches use the first two letters of the feature's code. */
  byPrefix: boolean;
  /** A prefix attribute was chosen: name matches must share the first two letters of the feature's prefix. */
  prefixSet: boolean;
}

const UY_PREFIX = "UY";
const ACCENTED_TO_PLAIN: Readonly<Record<string, string>> = { Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U" };
const DEPARTMENT_PREFIX_LENGTH = 2;

/** The same normalisation as name_alias (TRANSLATE(UPPER(name), 'ÁÉÍÓÚ', 'AEIOU')). */
const aliasOfName = (name: string | null): string | null => {
  const trimmed = name?.trim().toUpperCase() ?? "";
  if (trimmed === "") return null;
  return trimmed.replace(/[ÁÉÍÓÚ]/g, (letter) => ACCENTED_TO_PLAIN[letter] ?? letter);
};

const departmentOf = (code: string): string => code.slice(0, DEPARTMENT_PREFIX_LENGTH);

/** A polygon shape that the write can use: a Polygon or MultiPolygon with at least one coordinate. */
const isUsableGeometry = (geometry: ShapeGeometry): boolean =>
  (geometry.type === "Polygon" || geometry.type === "MultiPolygon") &&
  Array.isArray(geometry.coordinates) &&
  geometry.coordinates.length > 0;

const classOf = (locality: ShapeLocality): ShapeMatchClass => {
  if (locality.oficial || locality.hasOfficialMatch) return SHAPE_MATCH_CLASS.OFFICIAL;
  return locality.hasShape ? SHAPE_MATCH_CLASS.UPDATE : SHAPE_MATCH_CLASS.FILL;
};

const matchOf = (feature: ShapeFeatureRef, cls: ShapeMatchClass, code: string | null): ShapeMatch => ({
  line: feature.line,
  cls,
  code,
  featureCode: feature.code,
  featureName: feature.name,
  usable: isUsableGeometry(feature.geometry),
  clashes: false,
});

/** The locality of a feature by its code, exactly. */
const withoutUy = (code: string): string => (code.startsWith(UY_PREFIX) ? code.slice(UY_PREFIX.length) : code);

const localityByCode = (code: string, byCode: ReadonlyMap<string, ShapeLocality>): ShapeLocality | undefined =>
  code === "" ? undefined : byCode.get(code) ?? byCode.get(withoutUy(code));

/**
 * The department a name match must share: the prefix attribute when the upload has one (an empty value matches nothing), else the
 * first letters of the code attribute when there is one, else no department (the name must be unique across all localities).
 */
const departmentOfFeature = (feature: ShapeFeatureRef, options: ShapeMatchOptions): string | null | "none" => {
  if (options.prefixSet) {
    const prefix = feature.prefix?.trim() ?? "";
    return prefix === "" ? "none" : departmentOf(prefix);
  }
  if (options.byPrefix) {
    const featureCode = feature.code?.trim() ?? "";
    return featureCode === "" ? "none" : departmentOf(withoutUy(featureCode));
  }
  return null;
};

/** The localities a feature's name may mean: the same alias, within its department when the upload has one. */
const nameCandidatesOf = (
  feature: ShapeFeatureRef,
  byAlias: ReadonlyMap<string, readonly ShapeLocality[]>,
  options: ShapeMatchOptions
): readonly ShapeLocality[] => {
  const alias = aliasOfName(feature.name);
  const sameAlias = alias === null ? [] : byAlias.get(alias) ?? [];
  const department = departmentOfFeature(feature, options);
  if (department === "none") return [];
  if (department === null) return sameAlias;
  return sameAlias.filter((locality) => departmentOf(locality.code) === department);
};

const byAliasOf = (localities: readonly ShapeLocality[]): Map<string, ShapeLocality[]> => {
  const byAlias = new Map<string, ShapeLocality[]>();
  for (const locality of localities) {
    if (locality.nameAlias === null) continue;
    byAlias.set(locality.nameAlias, [...(byAlias.get(locality.nameAlias) ?? []), locality]);
  }
  return byAlias;
};

/** Every match of a locality that several features hit is ambiguous: a repeated code never reaches the write. */
const ambiguousRepeats = (matches: readonly ShapeMatch[]): ShapeMatch[] => {
  const counts = new Map<string, number>();
  for (const match of matches) {
    if (match.code !== null) counts.set(match.code, (counts.get(match.code) ?? 0) + 1);
  }
  return matches.map((match) => {
    const repeated = match.code !== null && (counts.get(match.code) ?? 0) > 1;
    const fillOrUpdate = match.cls === SHAPE_MATCH_CLASS.FILL || match.cls === SHAPE_MATCH_CLASS.UPDATE;
    return repeated && fillOrUpdate ? { ...match, cls: SHAPE_MATCH_CLASS.AMBIGUOUS } : match;
  });
};

/**
 * LG-19: matches each shapefile feature with one locality. By code first (exact, then without a leading UY); else by name equal to
 * name_alias, within the feature's department prefix when the upload has a code attribute. A name that matches more than one locality
 * is ambiguous, and so is a locality hit by more than one feature. Read-only.
 */
export function matchShapeFeatures(
  features: readonly ShapeFeatureRef[],
  localities: readonly ShapeLocality[],
  options: ShapeMatchOptions = { byPrefix: false, prefixSet: false }
): ShapeMatch[] {
  const byCode = new Map(localities.map((locality) => [locality.code, locality] as const));
  const byAlias = byAliasOf(localities);
  const matches = features.map((feature): ShapeMatch => {
    const code = feature.code?.trim() ?? "";
    const byCodeLocality = localityByCode(code, byCode);
    if (byCodeLocality !== undefined) return matchOf(feature, classOf(byCodeLocality), byCodeLocality.code);
    const candidates = nameCandidatesOf(feature, byAlias, options);
    if (candidates.length === 1) return matchOf(feature, classOf(candidates[0]), candidates[0].code);
    const cls = candidates.length > 1 ? SHAPE_MATCH_CLASS.AMBIGUOUS : SHAPE_MATCH_CLASS.UNMATCHED;
    return matchOf(feature, cls, null);
  });
  return ambiguousRepeats(matches);
}
