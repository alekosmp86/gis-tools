import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { getDownload } from "../jobs/shared/downloadStore";
import { failure, HTTP_STATUS } from "./jobHttp";

export interface FileDownloadOptions {
  contentType: string;
  extension: string;
  missingTokenMessage: string;
  notFoundMessage: string;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Serves a download file by its token only: the client never supplies a path, and only files with the given extension are served. */
export const createFileDownload =
  ({ contentType, extension, missingTokenMessage, notFoundMessage }: FileDownloadOptions) =>
  async (request: Request): Promise<Response> => {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    if (token === "") return failure(HTTP_STATUS.BAD_REQUEST, missingTokenMessage);
    const entry = getDownload(token);
    if (entry === undefined || !entry.fileName.endsWith(extension) || !(await fileExists(entry.filePath))) {
      return failure(HTTP_STATUS.NOT_FOUND, notFoundMessage);
    }
    const body = Readable.toWeb(createReadStream(entry.filePath)) as NodeWebReadableStream;
    return new Response(body as unknown as ReadableStream, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${entry.fileName}"`,
        "Content-Length": String(entry.bytes),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  };
