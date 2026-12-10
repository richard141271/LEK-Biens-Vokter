import { DetectorError } from "./types";
import type { WorkflowResponse } from "./roboflowResponse";

const TIMEOUT_MS = 30_000;

/**
 * Roboflow Workflow API (Torgeirs tilnærming).
 * POST til en workflow URL med base64-kodet bilde.
 *
 * Krever env-vars:
 *   - ROBOFLOW_API_KEY (Bearer-token)
 *   - ROBOFLOW_ENDPOINT (full workflow URL)
 */
export async function callRoboflowWorkflow(
  endpoint: string,
  apiKey: string,
  image: Uint8Array,
): Promise<WorkflowResponse> {
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        inputs: {
          image: {
            type: "base64",
            value: Buffer.from(image).toString("base64"),
          },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error(
      "Fikk ikke kontakt med Roboflow:",
      error instanceof Error ? error.message : String(error),
    );
    throw new DetectorError("Fikk ikke kontakt med Roboflow", "unavailable");
  }

  if (!response.ok) {
    throw new DetectorError(
      `Roboflow svarte med status ${response.status}`,
      "unavailable",
    );
  }

  try {
    const json = await response.json();
    return json as WorkflowResponse;
  } catch {
    throw new DetectorError("Svaret var ikke gyldig JSON", "bad_response");
  }
}

/**
 * Roboflow Direct Inference API (vår eksisterende tilnærming).
 * POST til https://detect.roboflow.com/{model}/{version}?api_key=...
 *
 * Krever env-vars:
 *   - ROBOFLOW_API_KEY
 *   - ROBOFLOW_MODEL_ID (default: "varroa-detection-sqgvi")
 *   - ROBOFLOW_MODEL_VERSION (default: "2")
 */
export async function callRoboflowDirect(
  model: string,
  version: string,
  apiKey: string,
  image: Uint8Array,
): Promise<unknown> {
  const url = `https://detect.roboflow.com/${encodeURIComponent(model)}/${encodeURIComponent(version)}?api_key=${encodeURIComponent(apiKey)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: Buffer.from(image),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error(
      "Fikk ikke kontakt med Roboflow:",
      error instanceof Error ? error.message : String(error),
    );
    throw new DetectorError("Fikk ikke kontakt med Roboflow", "unavailable");
  }

  if (!response.ok) {
    throw new DetectorError(
      `Roboflow svarte med status ${response.status}`,
      "unavailable",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new DetectorError("Svaret var ikke gyldig JSON", "bad_response");
  }
}
