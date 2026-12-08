const RING = "-56.10,-34.90 -56.00,-34.90 -56.00,-34.80 -56.10,-34.90";

const POLYGON = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${RING}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;

export const POINT = "<Point><coordinates>-56.1,-34.9</coordinates></Point>";

export const placemarkOf = (name: string, geometry: string = POLYGON, description = "Plano ABC"): string =>
  `<Placemark><name>${name}</name><description>${description}</description>${geometry}</Placemark>`;

export const kmlOf = (...placemarks: string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${placemarks.join("")}</Document></kml>`;
