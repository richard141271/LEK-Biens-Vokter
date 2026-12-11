import { DetectorError } from "./types";
import type { WorkflowResponse } from "./roboflowResponse";

const TIMEOUT_MS = 30_000;

/**
 * Roboflow Workflow API (Torgeirs tilnærming).
 *
 * VIKTIG: Workflowen henter bildet SELV fra en offentlig https-URL.
 * Vi sender IKKE base64 — Roboflow henter fra URL-en vi gir.
 *
 * POST til en workflow URL.
 * Krever: ROBOFLOW_INFERENCE_KEY (Bearer-token), ROBOFLOW_WORKFLOW_URL (valgfritt).
 */
export async function callRoboflowWorkflow(
  endpoint: string,
  apiKey: string,
  imageUrl: string,
): Promise<WorkflowResponse> {
  // Felle A: Roboflow avviser ikke-https-URL-er (f.eks. interne docker-URL-er).
  if (!/^https:\/\//i.test(imageUrl)) {
    throw new DetectorError(
      "Bilde-URL må være en offentlig https-URL",
      "bad_response",
    );
  }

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
          image: imageUrl,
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
