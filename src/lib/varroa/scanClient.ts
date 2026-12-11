/**
 * LEK-VarroaScan™ — klient for å scanne et bunnbrett-bilde.
 *
 * Ren TypeScript, ingen React-avhengighet. Sender bildet til
 * `/api/vision/analyze` (som bruker Torgeirs `getDetector()`-motor)
 * og returnerer et `VarroaScanResult` med risikovurdering.
 */

import type { VarroaRisk, VarroaRiskLevel, VarroaScanResult } from "./types";

/**
 * Terskler for risikovurdering av midd på bunnbrett (per 24t).
 * Disse er midlertidige og skal senere hentes fra Kunnskapsbasen.
 *
 * Kilde: norsk erfaringsverdi:
 *   - 0–3: lav (bare observer)
 *   - 4–9: moderat (vurder behandling)
 *   - 10+: høy (behandling anbefales)
 */
const RISK_THRESHOLDS: { max: number; level: VarroaRiskLevel; advice: string }[] = [
  { max: 3, level: "low", advice: "Ingen umiddelbar handling. Fortsett overvåking." },
  { max: 9, level: "moderate", advice: "Vurder middbehandling. Sjekk snu-tilstand." },
  { max: Infinity, level: "high", advice: "Behandling anbefales. Rådfør deg med kursvenn." },
];

const RISK_META: Record<VarroaRiskLevel, { label: string; color: string }> = {
  low: { label: "Lav", color: "bg-emerald-100 text-emerald-800" },
  moderate: { label: "Moderat", color: "bg-amber-100 text-amber-800" },
  high: { label: "Høy", color: "bg-red-100 text-red-800" },
};

/**
 * Beregner risikonivå basert på antall midd.
 */
export function computeRisk(count: number): VarroaRisk {
  const t = RISK_THRESHOLDS.find((r) => count <= r.max) ?? RISK_THRESHOLDS[RISK_THRESHOLDS.length - 1];
  const meta = RISK_META[t.level];
  return { level: t.level, label: meta.label, color: meta.color, advice: t.advice };
}

/**
 * Gjennomsnittlig konfidens over alle bokser (0–1).
 * Returnerer null hvis det ikke finnes noen bokser.
 */
export function averageConfidence(
  boxes: { confidence: number }[],
): number | null {
  if (!boxes || boxes.length === 0) return null;
  const sum = boxes.reduce((acc, b) => acc + (typeof b.confidence === "number" ? b.confidence : 0), 0);
  return Math.round((sum / boxes.length) * 1000) / 1000;
}

/**
 * Scanner et bilde via `/api/vision/analyze`.
 *
 * @param file - bildefil (forhåndsvis normalisert med `normalizeImage`)
 * @returns `VarroaScanResult` med risiko og konfidens
 * @throws Error hvis API-et svarer med feil
 */
export async function scanVarroaImage(file: File): Promise<VarroaScanResult> {
  const form = new FormData();
  form.append("image", file);

  const res = await fetch("/api/vision/analyze", {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    let reason = "Ukjent feil";
    try {
      const data = await res.json();
      reason = data?.error || data?.reason || `HTTP ${res.status}`;
    } catch {
      reason = `HTTP ${res.status}`;
    }
    throw new Error(reason);
  }

  const data = await res.json();
  const boxes = Array.isArray(data?.boxes) ? data.boxes : [];

  return {
    count: Number(data?.count ?? 0),
    countLow: Number(data?.countLow ?? 0),
    countHigh: Number(data?.countHigh ?? 0),
    boxes,
    modelVersion: String(data?.modelVersion ?? "ukjent"),
    confidence: averageConfidence(boxes),
    risk: computeRisk(Number(data?.count ?? 0)),
    scannedAt: new Date().toISOString(),
  };
}
