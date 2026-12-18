import { BinaryDbfReader } from "@/core/binary/BinaryDbfReader";
import { BinaryShpReader } from "@/core/binary/BinaryShpReader";
import { extractShapefileZip } from "@/core/binary/ZipShapefileExtractor";
import { ProjectionEngine } from "@/core/spatial/ProjectionEngine";
import type { ShapeGeometry } from "../../../jobs/localidades-mdm/domain/shapeMatch";
import { LOCALIDADES_SHAPE_MISSING_MESSAGE, LOCALIDADES_SHAPE_SRID_MESSAGE } from "../localidadesMdmTexts";

export interface ShapeRecordDraft {
  line: number;
  attributes: Record<string, unknown>;
  geometry: ShapeGeometry;
}

export interface ShapefileRead {
  srid: number;
  attributes: string[];
  records: ShapeRecordDraft[];
  dropped: number;
}

interface ShapefileParts {
  shp: Uint8Array;
  dbf: Uint8Array;
  prjText: string | null;
  cpgText: string | null;
}

const DEFAULT_ENCODING = "windows-1252";
const SHP_EXTENSION = ".shp";
const DBF_EXTENSION = ".dbf";
const PRJ_EXTENSION = ".prj";
const CPG_EXTENSION = ".cpg";
const ZIP_EXTENSION = ".zip";

const extensionOf = (fileName: string): string => fileName.slice(fileName.lastIndexOf(".")).toLowerCase();

const byExtension = (files: readonly File[], extension: string): File | undefined =>
  files.find((file) => extensionOf(file.name) === extension);

const textOfFile = async (file: File | undefined): Promise<string | null> => (file ? file.text() : null);

/** The parts of a shapefile: the .zip, or the .shp and .dbf picked together with the optional .prj and .cpg. */
async function zipPartsOf(zip: File): Promise<ShapefileParts> {
  const extracted = await extractShapefileZip(new Uint8Array(await zip.arrayBuffer()));
  if (!extracted.shpBuffer || !extracted.dbfBuffer) throw new Error(LOCALIDADES_SHAPE_MISSING_MESSAGE);
  return {
    shp: extracted.shpBuffer,
    dbf: extracted.dbfBuffer,
    prjText: extracted.prjText ?? null,
    cpgText: extracted.cpgText ?? null,
  };
}

async function filePartsOf(files: readonly File[]): Promise<ShapefileParts> {
  const shp = byExtension(files, SHP_EXTENSION);
  const dbf = byExtension(files, DBF_EXTENSION);
  if (!shp || !dbf) throw new Error(LOCALIDADES_SHAPE_MISSING_MESSAGE);
  return {
    shp: new Uint8Array(await shp.arrayBuffer()),
    dbf: new Uint8Array(await dbf.arrayBuffer()),
    prjText: await textOfFile(byExtension(files, PRJ_EXTENSION)),
    cpgText: await textOfFile(byExtension(files, CPG_EXTENSION)),
  };
}

async function partsOf(files: readonly File[]): Promise<ShapefileParts> {
  const zip = byExtension(files, ZIP_EXTENSION);
  return zip !== undefined ? zipPartsOf(zip) : filePartsOf(files);
}

/** The DBF encoding the .cpg names; windows-1252 when there is none. */
const encodingOf = (cpgText: string | null): string => {
  const named = cpgText?.trim() ?? "";
  return named === "" ? DEFAULT_ENCODING : named;
};

/** LG-19: every record of the shapefile, in the SRID of its .prj, read with the project's binary readers (no preview cap). */
export async function readShapefileFeatures(files: readonly File[]): Promise<ShapefileRead> {
  const parts = await partsOf(files);
  const srid = parts.prjText === null ? null : ProjectionEngine.extractEpsg(parts.prjText);
  if (srid === null) throw new Error(LOCALIDADES_SHAPE_SRID_MESSAGE);
  const shpReader = new BinaryShpReader(parts.shp);
  const dbfReader = new BinaryDbfReader(parts.dbf, encodingOf(parts.cpgText));
  const records: ShapeRecordDraft[] = [];
  let dropped = 0;
  for (let line = 0; line < dbfReader.header.recordCount; line++) {
    const geometry = shpReader.readGeometry(line);
    if (geometry === null) {
      dropped += 1;
      continue;
    }
    records.push({ line, attributes: dbfReader.readRecord(line) ?? {}, geometry: geometry as ShapeGeometry });
  }
  return { srid, attributes: dbfReader.header.fields.map((field) => field.name), records, dropped };
}
