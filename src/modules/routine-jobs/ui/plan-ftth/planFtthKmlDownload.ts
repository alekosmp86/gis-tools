import { downloadBlob } from "../shared/downloadBlob";
import { createRoutineJobsClient } from "../shared/routineJobsClient";

const client = createRoutineJobsClient();
const KML_MIME_TYPE = "application/vnd.google-earth.kml+xml";

export async function downloadPlanFtthKml(token: string, fileName: string): Promise<void> {
  const blob = await client.fetchPlanFtthKml(token);
  downloadBlob(new Blob([blob], { type: KML_MIME_TYPE }), fileName);
}
