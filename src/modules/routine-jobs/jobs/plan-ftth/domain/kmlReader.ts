import { parseXmlTree, type XmlNode } from "./xmlTree";

export type KmlGeometry =
  | { kind: "polygon"; rings: string[] }
  | { kind: "unsupported"; reason: string };

export interface KmlPlacemark {
  name: string | null;
  description: string | null;
  geometry: KmlGeometry;
}

const GEOMETRY_NAMES: ReadonlySet<string> = new Set([
  "Point",
  "LineString",
  "LinearRing",
  "Polygon",
  "MultiGeometry",
  "Model",
  "Track",
  "MultiTrack",
]);

const unsupported = (reason: string): KmlGeometry => ({ kind: "unsupported", reason });

const childrenNamed = (node: XmlNode, name: string): XmlNode[] => node.children.filter((child) => child.name === name);

const textOf = (node: XmlNode, name: string): string | null => childrenNamed(node, name)[0]?.text ?? null;

function placemarksIn(node: XmlNode, found: XmlNode[] = []): XmlNode[] {
  for (const child of node.children) {
    if (child.name === "Placemark") found.push(child);
    placemarksIn(child, found);
  }
  return found;
}

function ringTextsOf(polygon: XmlNode, boundary: string): string[] {
  return childrenNamed(polygon, boundary)
    .flatMap((element) => childrenNamed(element, "LinearRing"))
    .map((ring) => textOf(ring, "coordinates") ?? "");
}

function polygonOf(polygon: XmlNode): KmlGeometry {
  const outer = ringTextsOf(polygon, "outerBoundaryIs");
  if (outer.length !== 1) return unsupported("el polígono necesita exactamente un anillo exterior");
  return { kind: "polygon", rings: [...outer, ...ringTextsOf(polygon, "innerBoundaryIs")] };
}

function geometryOf(placemark: XmlNode): KmlGeometry {
  const geometries = placemark.children.filter((child) => GEOMETRY_NAMES.has(child.name));
  if (geometries.length === 0) return unsupported("no tiene geometría");
  if (geometries.length > 1) return unsupported("tiene más de una geometría");
  const [geometry] = geometries;
  if (geometry.name !== "Polygon") {
    return unsupported(`tiene una geometría ${geometry.name}: solo se admite Polygon`);
  }
  return polygonOf(geometry);
}

export function readKmlPlacemarks(kml: string): KmlPlacemark[] {
  return placemarksIn(parseXmlTree(kml)).map((placemark) => ({
    name: textOf(placemark, "name"),
    description: textOf(placemark, "description"),
    geometry: geometryOf(placemark),
  }));
}
