import type { Detector, DetectionResult } from "./types";
import { DetectorError } from "./types";
import { RoboflowDetector } from "./roboflowDetector";
import { getDirectPredictions, directToBox } from "./roboflowResponse";

// Terskler — identiske med RoboflowDetector for konsistens.
const THRESHOLD_STRICT = 0.7;
const THRESHOLD_MID = 0.5;
const THRESHOLD_LOOSE = 0.3;

// Circuit breaker-konfigurasjon.
const CB_FAILURE_THRESHOLD = 3; // antall påfølgende feil før circuit åpnes
const CB_OPEN_DURATION_MS = 60_000; // hvor lenge circuit forblir åpen
const INFERENCE_TIMEOUT_MS = 30_000;

/**
 * Circuit breaker-state (module-level singleton).
 * Holder rede på påfølgende feil og når circuit åpnes.
 */
const circuitState = {
  consecutiveFailures: 0,
  openUntil: 0,
};

function isCircuitOpen(): boolean {
  return Date.now() < circuitState.openUntil;
}

function recordSuccess(): void {
  circuitState.consecutiveFailures = 0;
}

function recordFailure(): void {
  circuitState.consecutiveFailures += 1;
  if (circuitState.consecutiveFailures >= CB_FAILURE_THRESHOLD) {
    circuitState.openUntil = Date.now() + CB_OPEN_DURATION_MS;
    console.warn(
      `[SELF-HOSTED] Circuit breaker ÅPENT etter ${circuitState.consecutiveFailures} feil. Fallback til Cloud i ${CB_OPEN_DURATION_MS / 1000}s.`,
    );
  }
}

function resetCircuit(): void {
  circuitState.consecutiveFailures = 0;
  circuitState.openUntil = 0;
}

/**
 * Self-Hosted Roboflow Inference Server.
 *
 * Sender bildet direkte til lokal inference-server (Docker) i stedet for
 * Roboflow Cloud. Gjelder RF-DETR v5 (Apache 2.0-lisens).
 *
 * Krever:
 *   - ROBOFLOW_INFERENCE_URL (f.eks. http://roboflow-inference:9001)
 *   - ROBOFLOW_INFERENCE_KEY (for å laste modell automatisk)
 *   - ROBOFLOW_MODEL_ID (f.eks. varroa-detection-sqgvi/5)
 *
 * Fallback: ved feil eller åpen circuit breaker → RoboflowDetector (cloud).
 */
export class SelfHostedRoboflowDetector implements Detector {
  private fallbackDetector: RoboflowDetector;

  constructor() {
    this.fallbackDetector = new RoboflowDetector();
  }

  async analyze(imageUrl: string): Promise<DetectionResult> {
    // Hvis circuit er åpen, gå direkte til fallback.
    if (isCircuitOpen()) {
      console.warn("[SELF-HOSTED] Circuit åpen — bruker Cloud fallback.");
      return this.fallbackDetector.analyze(imageUrl);
    }

    const inferenceUrl = (process.env.ROBOFLOW_INFERENCE_URL ?? "").trim();
    const apiKey = process.env.ROBOFLOW_INFERENCE_KEY || process.env.ROBOFLOW_API_KEY;
    const modelId = (process.env.ROBOFLOW_MODEL_ID ?? "varroa-detection-sqgvi/5").trim();

    if (!inferenceUrl || !apiKey) {
      console.warn(
        "[SELF-HOSTED] Mangler ROBOFLOW_INFERENCE_URL eller ROBOFLOW_INFERENCE_KEY — fallback til Cloud.",
      );
      return this.fallbackDetector.analyze(imageUrl);
    }

    try {
      // Last ned bildet fra offentlig URL.
      const imgResp = await fetch(imageUrl, {
        signal: AbortSignal.timeout(INFERENCE_TIMEOUT_MS),
      });
      if (!imgResp.ok) {
        throw new DetectorError(
          `Kunne ikke laste ned bilde: HTTP ${imgResp.status}`,
          "unavailable",
        );
      }
      const imageBuffer = Buffer.from(await imgResp.arrayBuffer());

      // Send til lokal inference-server som multipart form-data.
      const formData = new FormData();
      formData.append(
        "file",
        new Blob([imageBuffer], { type: "image/jpeg" }),
        "image.jpg",
      );

      // api_key som query-param gjør at serveren laster modellen automatisk.
      const endpoint = `${inferenceUrl.replace(/\/$/, "")}/${modelId}?api_key=${apiKey}`;

      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
        signal: AbortSignal.timeout(INFERENCE_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new DetectorError(
          `Inference server svarte med HTTP ${response.status}`,
          "unavailable",
        );
      }

      const data = await response.json();
      const predictions = getDirectPredictions(data);
      if (predictions === null) {
        throw new DetectorError(
          "Inference server svarte uten predictions",
          "bad_response",
        );
      }

      recordSuccess();

      const rawBoxes = predictions.map(directToBox);
      const boxes = rawBoxes.filter((b) => b.confidence >= THRESHOLD_LOOSE);

      const antall = (grense: number) =>
        boxes.filter((b) => b.confidence >= grense).length;

      return {
        count: antall(THRESHOLD_MID),
        countLow: antall(THRESHOLD_STRICT),
        countHigh: antall(THRESHOLD_LOOSE),
        boxes,
        modelVersion: `self-hosted:${modelId}`,
      };
    } catch (err) {
      // Logg feilen, men IKKJE kast videre — gå til fallback.
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[SELF-HOSTED] Feil: ${msg} — fallback til Cloud.`);
      recordFailure();

      try {
        return await this.fallbackDetector.analyze(imageUrl);
      } catch (fallbackErr) {
        // Hvis cloud også feiler, kast den opprinnelige self-hosted feilen
        // (med mindre cloud feilen er mer spesifikk).
        const fmsg =
          fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        console.error(`[FALLBACK → CLOUD] Også feilet: ${fmsg}`);
        if (fallbackErr instanceof DetectorError) {
          throw fallbackErr;
        }
        throw err;
      }
    }
  }
}

// Eksporter for testing.
export { isCircuitOpen, recordFailure, recordSuccess, resetCircuit };
