import type { Detector, DetectionResult } from "./types";

/**
 * Mock-detektor for testing og utvikling uten Roboflow.
 * Returnerer et deterministisk estimat basert på URL-lengde
 * (så resultatet er reproduserbart for samme bilde).
 */
export class MockDetector implements Detector {
  async analyze(imageUrl: string): Promise<DetectionResult> {
    const size = imageUrl.length;
    const count = (size % 36) + 5;

    const boxes = Array.from({ length: count }, (_, i) => ({
      x: ((i * 37) % 1000) + 10,
      y: ((i * 53) % 1000) + 10,
      width: 20 + (i % 10) * 3,
      height: 20 + (i % 10) * 3,
      confidence: 0.5 + ((i % 5) * 0.1),
    }));

    return {
      count,
      countLow: Math.max(0, count - 5),
      countHigh: count + 5,
      boxes,
      modelVersion: "mock-v1",
    };
  }
}
