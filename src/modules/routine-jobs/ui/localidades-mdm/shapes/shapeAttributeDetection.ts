/** The attribute a shapefile names by a known field name, matched case-insensitively in the order listed. */
const FIELD_CANDIDATES = {
  code: ["cloc_iso", "codigo", "code"],
  name: ["nombre", "nombloc", "name", "nombre_loc"],
  prefix: ["codloc_cor"],
} as const;

export interface DetectedShapeAttributes {
  codeAttr: string | null;
  nameAttr: string | null;
  prefixAttr: string | null;
}

const attributeNamed = (attributes: readonly string[], candidates: readonly string[]): string | null => {
  for (const candidate of candidates) {
    const found = attributes.find((attribute) => attribute.toLowerCase() === candidate);
    if (found !== undefined) return found;
  }
  return null;
};

/** Preselects the code, name and prefix attributes a file carries under the names the MDM layers use; none when absent. */
export function detectShapeAttributes(attributes: readonly string[]): DetectedShapeAttributes {
  return {
    codeAttr: attributeNamed(attributes, FIELD_CANDIDATES.code),
    nameAttr: attributeNamed(attributes, FIELD_CANDIDATES.name),
    prefixAttr: attributeNamed(attributes, FIELD_CANDIDATES.prefix),
  };
}