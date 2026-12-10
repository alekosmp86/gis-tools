export interface PlanFtthKmlRow {
  conca: string;
  fuente_geom: string | null;
  kml: string;
}

const KML_HEADER = '<?xml version="1.0" encoding="UTF-8"?>';
const KML_OPEN = '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>';
const KML_CLOSE = "</Document></kml>";
const XML_ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

const escapeXml = (value: string): string => value.replace(/[&<>"']/g, (char) => XML_ENTITIES[char] ?? char);

const descriptionOf = (fuenteGeom: string | null): string =>
  fuenteGeom ? `<description>${escapeXml(fuenteGeom)}</description>` : "";

const placemarkOf = (row: PlanFtthKmlRow): string =>
  `<Placemark><name>${escapeXml(row.conca)}</name>${descriptionOf(row.fuente_geom)}${row.kml}</Placemark>`;

export function buildPlanFtthKml(documentName: string, rows: readonly PlanFtthKmlRow[]): string {
  return [
    KML_HEADER,
    `${KML_OPEN}<name>${escapeXml(documentName)}</name>`,
    ...rows.map(placemarkOf),
    KML_CLOSE,
  ].join("\n");
}
