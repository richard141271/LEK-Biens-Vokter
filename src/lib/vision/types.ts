/**
 * Vision-motor for LEK-Biens Vokter™
 *
 * Portert og tilpasset fra Torgeirs LEK_VarroaScan_DEV (src/lib/roboflow/).
 * Ren TypeScript, ingen rammeverk-avhengighet — fungerer på Next 14, 16, etc.
 *
 * Prinsipp: utbyttbar detektor via Detector-interface.
 *   - RoboflowDetector (vår nåværende modell)
 *   - MockDetector (for testing uten Roboflow)
 *   - Fremtidig: studentenes modell, eller en bedre Roboflow-versjon
 *
 * Velg implementasjon via env-var DETECTOR (default: "roboflow").
 */

// Én boks rundt ett funn (ett mistenkt midd).
// Koordinater er i piksler på ORIGINALbildet, øvre venstre hjørne.
export type BoundingBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number; // 0 til 1
};

// Svaret fra en vellykket analyse.
export type DetectionResult = {
  count: number; // beste estimat
  countLow: number; // laveste rimelige antall (streng terskel)
  countHigh: number; // høyeste rimelige antall (løs terskel)
  boxes: BoundingBox[]; // alle funn (for admin-gjennomgang)
  modelVersion: string; // hvilken modell som ga svaret
};

// Hvorfor en analyse kan feile.
export type DetectorErrorReason =
  | "not_configured" // mangler nøkkel eller adresse
  | "unavailable" // Roboflow nede, time-out, kvote tom
  | "bad_response"; // svaret hadde ikke formen vi forventet

// Vår egen feiltype. Kastes når analysen feiler, i stedet for å returnere count: 0.
export class DetectorError extends Error {
  constructor(
    message: string,
    public reason: DetectorErrorReason,
  ) {
    super(message);
    this.name = "DetectorError";
  }
}

// Kontrakten: alle detektorer må ha analyze().
// Roboflow Workflow-APIet henter bildet selv, så vi sender en OFFENTLIG https-URL.
// Gir tilbake et resultat, eller kaster DetectorError.
export interface Detector {
  analyze(imageUrl: string): Promise<DetectionResult>;
}
