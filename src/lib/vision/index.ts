import type { Detector } from "./types";
import { DetectorError } from "./types";
import { RoboflowDetector } from "./roboflowDetector";
import { MockDetector } from "./mockDetector";

export type { Detector, DetectionResult, BoundingBox, DetectorErrorReason } from "./types";
export { DetectorError } from "./types";
export { RoboflowDetector } from "./roboflowDetector";
export { MockDetector } from "./mockDetector";

/**
 * Eneste stedet som vet hvilken detektor appen bruker.
 *
 * Styres av env-var DETECTOR:
 *   - "roboflow" (default): RoboflowDetector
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
  if (kind === "mock") {
    return new MockDetector();
  }
  throw new DetectorError(`Ukjent DETECTOR: ${kind}`, "not_configured");
}
