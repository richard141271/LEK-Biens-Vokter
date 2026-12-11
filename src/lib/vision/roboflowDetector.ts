import type { Detector, DetectionResult } from "./types";
import { DetectorError } from "./types";
import { callRoboflowWorkflow } from "./roboflowClient";
import { getWorkflowPredictions, workflowToBox } from "./roboflowResponse";

// Terskler for konfidens. Disse er midlertidige — skal kalibreres mot et valid-sett.
const THRESHOLD_STRICT = 0.7; // bare sikre midd → countLow
const THRESHOLD_MID = 0.5; // beste estimat → count
const THRESHOLD_LOOSE = 0.3; // også usikre → countHigh

// Torgeirs Workflow-endepunkt brukes som standard.
// Kan overstyres med ROBOFLOW_WORKFLOW_URL.
const DEFAULT_WORKFLOW_URL =
  "https://serverless.roboflow.com/lek-vision-lab/workflows/varroa-detection-v2-logic";

/**
 * Roboflow-detektor — bruker Torgeirs Workflow API.
 *
 * Krever: ROBOFLOW_INFERENCE_KEY (private API-nøkkel som bearer-token).
 * Valgfritt: ROBOFLOW_WORKFLOW_URL (overstyrer standard endepunkt).
 */
export class RoboflowDetector implements Detector {
  async analyze(imageUrl: string): Promise<DetectionResult> {
    const apiKey = this.resolveApiKey();
    if (!apiKey) {
      throw new DetectorError(
        "Mangler ROBOFLOW_INFERENCE_KEY",
        "not_configured",
      );
    }

    // Felle B: tom/blank env-var skal falle tilbake på standard-URL.
    // (env ?? "") sikrer nullish → tom streng, .trim() fjerner blanke,
    //  || DEFAULT sørger for at tom/blank gir standard-URL.)
    const endpoint =
      (process.env.ROBOFLOW_WORKFLOW_URL ?? "").trim() || DEFAULT_WORKFLOW_URL;

    const data = await callRoboflowWorkflow(endpoint, apiKey, imageUrl);
    const predictions = getWorkflowPredictions(data);
    if (predictions === null) {
      throw new DetectorError("Svaret mangler predictions", "bad_response");
    }

    const rawBoxes = predictions.map(workflowToBox);

    // Behold alle funn over laveste terskel, så admin kan se kandidatene.
    const boxes = rawBoxes.filter((b) => b.confidence >= THRESHOLD_LOOSE);

    const antall = (grense: number) =>
      boxes.filter((b) => b.confidence >= grense).length;

    return {
      count: antall(THRESHOLD_MID),
      countLow: antall(THRESHOLD_STRICT),
      countHigh: antall(THRESHOLD_LOOSE),
      boxes,
      modelVersion: "roboflow-workflow:varroa-detection-v2-logic",
    };
  }

  private resolveApiKey(): string | undefined {
    return process.env.ROBOFLOW_INFERENCE_KEY || process.env.ROBOFLOW_API_KEY;
  }
}
