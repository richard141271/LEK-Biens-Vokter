import type { Detector } from "./types";
import { DetectorError } from "./types";
import { RoboflowDetector } from "./roboflowDetector";
import { MockDetector } from "./mockDetector";
import { SelfHostedRoboflowDetector } from "./selfHostedDetector";

export type { Detector, DetectionResult, BoundingBox, DetectorErrorReason } from "./types";
export { DetectorError } from "./types";
export { RoboflowDetector } from "./roboflowDetector";
export { MockDetector } from "./mockDetector";
export { SelfHostedRoboflowDetector } from "./selfHostedDetector";

/**
 * Eneste stedet som vet hvilken detektor appen bruker.
 *
 * Styres av env-var DETECTOR:
 *   - "roboflow" (default): RoboflowDetector (Cloud Workflow)
 *   - "selfhosted": SelfHostedRoboflowDetector (lokal inference-server med fallback til Cloud)
 *   - "mock": MockDetector (for testing)
 *
 * For å legge til en ny detektor (f.eks. studentenes modell),
 * opprett en klasse som implementerer Detector og legg til en if-test her.
 */
export function getDetector(): Detector {
  const kind = (process.env.DETECTOR ?? "roboflow");
  if (kind === "roboflow") {
    return new RoboflowDetector();
  }
  if (kind === "selfhosted") {
    return new SelfHostedRoboflowDetector();
  }
  if (kind === "mock") {
    return new MockDetector();
  }
  throw new DetectorError(`Ukjent DETECTOR: ${kind}`, "not_configured");
}
