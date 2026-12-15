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
 * Disse er hentet direkte fra LEK-VarroaScan™ (varroaTypes.ts → getMiteCountCategory).
 *
 *   - 0–3:  lav (lavt antall)
 *   - 4–19: moderat (middels antall)
 *   - 20+:  høy (behandling anbefales)
 */
const RISK_THRESHOLDS: { max: number; level: VarroaRiskLevel; advice: string }[] = [
  { max: 3, level: "low", advice: "Lavt antall midd. Fortsett overvåking." },
  { max: 19, level: "moderate", advice: "Middels antall – observer neste uke og vurder behandling." },
  { max: Infinity, level: "high", advice: "Behandling anbefales! Dette er en AI-forutsigelse, ikke et medisinsk råd. Rådfør deg med kursvenn." },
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
 * Viktig: bildet MÅ være lastet opp til en offentlig https-URL FØR denne
 * kalles. Roboflow Workflow-APIet henter bildet selv — vi sender IKKE
 * billedata over APIet. Dette holder forespørselen liten (kun JSON) og
 * sparer tid.
 *
 * @param imageUrl - offentlig https-URL til bunnbrett-bildet
 * @param imagePath - (valgfritt) stien i Storage-bucketen. Hvis oppgitt,
 *                    lagres skanningsresultatet i `varroa_submissions`
 *                    slik at det blir synlig i admin. Brukes av kube-
 *                    inspeksjonsflyten.
 * @returns `VarroaScanResult` med risiko og konfidens
 * @throws Error hvis API-et svarer med feil
 */
export async function scanVarroaImage(
  imageUrl: string,
  imagePath?: string,
): Promise<VarroaScanResult> {
  const body: Record<string, string> = { imageUrl };
  if (imagePath) body.imagePath = imagePath;

  const res = await fetch("/api/vision/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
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
