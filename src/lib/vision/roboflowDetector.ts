import type { Detector, DetectionResult } from "./types";
import { DetectorError } from "./types";
import { callRoboflowWorkflow, callRoboflowDirect } from "./roboflowClient";
import {
  getWorkflowPredictions,
  workflowToBox,
  getDirectPredictions,
  directToBox,
} from "./roboflowResponse";

// Terskler for konfidens. Disse er midlertidige — skal kalibreres mot et valid-sett.
const THRESHOLD_STRICT = 0.7; // bare sikre midd → countLow
const THRESHOLD_MID = 0.5; // beste estimat → count
const THRESHOLD_LOOSE = 0.3; // også usikre → countHigh

/**
 * Roboflow-detektor.
 *
 * Støtter to API-tilnærminger (velges automatisk basert på env-vars:
 *
 * A) Workflow API (Torgeirs tilnærming) — hvis ROBOFLOW_ENDPOINT er satt:
 *    Krever: ROBOFLOW_API_KEY, ROBOFLOW_ENDPOINT, ROBOFLOW_MODEL_ID
 *
 * B) Direct Inference API (vår eksisterende) — hvis ikke:
 *    Krever: ROBOFLOW_API_KEY
 *    Valgfritt: ROBOFLOW_MODEL_ID (default: varroa-detection-sqgvi),
 *               ROBOFLOW_MODEL_VERSION (default: 2)
 */
export class RoboflowDetector implements Detector {
  async analyze(image: Uint8Array): Promise<DetectionResult> {
    const apiKey = this.resolveApiKey();
    if (!apiKey) {
      throw new DetectorError(
        "Mangler ROBOFLOW_API_KEY",
        "not_configured",
      );
    }

    const endpoint = process.env.ROBOFLOW_ENDPOINT;
    const modelId = process.env.ROBOFLOW_MODEL_ID ?? "varroa-detection-sqgvi";

    let rawBoxes: Array<{ x: number; y: number; width: number; height: number; confidence: number }>;

    if (endpoint) {
      // A) Workflow API
      const data = await callRoboflowWorkflow(endpoint, apiKey, image);
      const predictions = getWorkflowPredictions(data);
      if (predictions === null) {
        throw new DetectorError("Svaret mangler predictions", "bad_response");
      }
      rawBoxes = predictions.map(workflowToBox);
    } else {
      // B) Direct Inference API
      const version = process.env.ROBOFLOW_MODEL_VERSION ?? "2";
      const data = await callRoboflowDirect(modelId, version, apiKey, image);
      const predictions = getDirectPredictions(data as { predictions?: Array<{x:number;y:number;width:number;height:number;confidence:number}>});
      if (predictions === null) {
        throw new DetectorError("Svaret mangler predictions", "bad_response");
      }
      rawBoxes = predictions.map(directToBox);
    }

    // Behold alle funn over laveste terskel, så admin kan se kandidatene.
    const boxes = rawBoxes
      .filter((b) => b.confidence >= THRESHOLD_LOOSE)
      .map((b) => ({
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        confidence: b.confidence,
      }));

    const antall = (grense: number) =>
      boxes.filter((b) => b.confidence >= grense).length;

    return {
      count: antall(THRESHOLD_MID),
      countLow: antall(THRESHOLD_STRICT),
      countHigh: antall(THRESHOLD_LOOSE),
      boxes,
      modelVersion: `roboflow-${modelId}`,
    };
  }

  private resolveApiKey(): string | undefined {
    return (
      process.env.ROBOFLOW_API_KEY ||
      process.env.ROBOWFLOW_API_KEY ||
      process.env.ROBoflow_API_KEY ||
      process.env.ROBOWFLOW_KEY
    );
  }
}
