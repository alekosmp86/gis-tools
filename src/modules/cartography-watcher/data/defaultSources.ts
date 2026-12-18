import { DEFAULT_PORTAL_HOST } from "../domain/sourceNaming";
import { WatchedSourceKind, type WatchedSource } from "../types";

/**
 * Sources the module ships with: the national spatial data infrastructure datasets this tool was
 * built to track, and the Correo layer of unofficial localities that the MDM localities job reads
 * from a shapefile. They cannot be removed, only added to.
 */
export const DEFAULT_WATCHED_SOURCES: ReadonlyArray<WatchedSource> = [
  {
    id: "ide-ejes-vias-circulacion",
    title: "Ejes de vías de circulación",
    datasetSlug: "ide-ejes-vias-circulacion",
    portalHost: DEFAULT_PORTAL_HOST,
    description:
      "Geometría de ejes viales departamentales, nomenclatura oficial de calles y números de puerta.",
    isDefault: true,
  },
  {
    id: "ide-direcciones-geograficas-del-uruguay",
    title: "Direcciones Geográficas del Uruguay",
    datasetSlug: "ide-direcciones-geograficas-del-uruguay",
    portalHost: DEFAULT_PORTAL_HOST,
    description: "Sistema de direccionamiento único nacional y códigos postales departamentales.",
    isDefault: true,
  },
  {
    id: "correo-localidades-no-oficiales",
    title: "Localidades Correo (no oficiales)",
    datasetSlug: "correo-localidades-no-oficiales",
    portalHost: "geo.correo.com.uy",
    description:
      "Capa de localidades no oficiales publicada por Correo. Se descarga como shapefile (ZIP) y se usa para cargar las formas de las localidades MDM.",
    isDefault: true,
    kind: WatchedSourceKind.DIRECT_URL,
    directUrl:
      "https://geo.correo.com.uy/geoserver/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=visualizador:localidades_no_oficiales&outputFormat=shape-zip",
  },
];
