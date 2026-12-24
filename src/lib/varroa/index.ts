/**
 * LEK-VarroaScan™ som modul — public API
 *
 * Eksporterer alt en UI trenger for å:
 *   1. Scanne et bunnbrett-bilde (AI-deteksjon via Torgeirs motor)
 *   2. Vise resultatet med risikovurdering
 *   3. Skrive observasjonen til hoveddatabasen med full kube-kontekst
 *
 * Struktur etter Torgeirs mønster: interface-first, små filer,
 * ingen React-avhengighet i kjernelogikken.
 */

export type {
  VarroaScanResult,
  VarroaRisk,
  VarroaRiskLevel,
  VarroaObservationInput,
  VarroaBoardCase,
} from "./types";

export { scanVarroaImage, computeRisk, averageConfidence } from "./scanClient";
export {
  recordVarroaObservation,
  type ObservationRecordResult,
  VarroaRpcNotFoundError,
  VarroaNetworkError,
  VarroaObservationError,
} from "./observationRecorder";
export {
  queuePendingObservation,
  getPendingObservations,
  removePendingObservation,
  clearPendingObservations,
  replayPendingObservations,
  type PendingObservation,
  type PendingObservationErrorType,
} from "./observationQueue";
export {
  compressVarroaImage,
  validateVarroaImage,
  annotateVarroaImage,
  type ImageQualityResult,
  type AnnotatedImageResult,
} from "./imageProcessing";
