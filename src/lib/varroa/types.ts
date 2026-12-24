/**
 * LEK-VarroaScan™ som modul — type-definisjoner
 *
 * Ren TypeScript, ingen rammeverk-avhengighet.
 * Bygget etter samme mønster som Torgeirs vision-motor (`src/lib/vision/`).
 */

import type { BoundingBox } from "../vision/types";

/**
 * Resultat fra en AI-scanning av et bunnbrett-bilde.
 * Speiler `DetectionResult` fra vision-motoren, men med risikovurdering
 * og lokal tidsstempel.
 */
export type VarroaScanResult = {
  count: number; // beste estimat (midterste terskel)
  countLow: number; // streng terskel
  countHigh: number; // løs terskel
  boxes: BoundingBox[]; // funn fra AI
  modelVersion: string; // hvilken modell
  confidence: number | null; // gjennomsnittlig konfidens (0–1), null hvis ingen bokser
  risk: VarroaRisk; // risikovurdering
  scannedAt: string; // ISO-tidspunkt
};

/**
 * Risikovurdering basert på antall midd per 24t bunnbrett.
 * Tersklene er midlertidige — skal flyttes til Kunnskapsbasen (KB).
 */
export type VarroaRiskLevel = "low" | "moderate" | "high";

export type VarroaRisk = {
  level: VarroaRiskLevel;
  label: string; // "Lav" | "Moderat" | "Høy"
  color: string; // tailwind fargeklasse for badge
  advice: string; // anbefaling
};

/**
 * Input for å registrere en varroa-observasjon i hoveddatabasen.
 * Kontekst arves fra kube-inspeksjonen (kontekst ved fødsel).
 */
export type VarroaObservationInput = {
  hiveId: string;
  apiaryId: string;
  ownerId: string;
  observedBy: string;
  method: "bunnbrett" | "alcohol_wash" | "sugar_roll" | "visual";
  miteCount: number;
  miteCountManual?: number | null;
  confidence?: number | null;
  beesEstimate?: number | null;
  broodFrames?: number | null;
  hiveStateSnapshot?: Record<string, unknown> | null;
  treatmentContext?: Record<string, unknown> | null;
  observedAt?: string | null; // ISO; default = nå
  images?: string[] | null; // bilde-URL-er
  // Bunnbrett-workflow
  boardInsertedAt?: string | null; // når brettet ble satt inn
  exposureDurationHours?: number | null; // hvor lenge brettet har ligget (timer)
  caseId?: string | null; // hvilken bunnbrett-sak observasjonen tilhører
};

/**
 * En bunnbrett-sak (case) — representerer én periode med bunnbrett
 * i en kube, fra innsetting til avslutning.
 */
export type VarroaBoardCase = {
  id: string;
  hive_id: string;
  apiary_id: string | null;
  owner_id: string | null;
  status: "active" | "completed" | "cancelled";
  board_inserted_at: string;
  bees_estimate: number | null;
  brood_frames: number | null;
  notes: string | null;
  created_at: string;
  completed_at: string | null;
};
