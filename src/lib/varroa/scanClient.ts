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
 *
 * Tersklene gjelder for en normalstor koloni (~10 yngelrammer).
 * For mindre koloni (færlegger) skaleres tersklene ned, siden samme
 * midd-antall er proporsjonalt farligere.
 */
const BASE_THRESHOLDS: { max: number; level: VarroaRiskLevel; advice: string }[] = [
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
 * Estimerer bier-populasjon fra bistyrke (yngelrammer).
 * Omtrent 2500 bier per yngelramme (standard antagelse).
 */
export function estimateBeePopulation(broodFrames: number): number {
  return Math.max(500, Math.round(broodFrames * 2500));
}

/**
 * Beregner risikonivå basert på antall midd, justert for bier-populasjon.
 *
 * Tersklene er opprinnelig kalibrert for ~10 yngelrammer. For mindre
 * kolonier skaleres tersklene proporsjonalt ned.
 *
 * @param count - antall midd funnet
 * @param broodFrames - bistyrke (yngelrammer), hvis kjent
 */
export function computeRisk(count: number, broodFrames?: number | null): VarroaRisk {
  let thresholds = BASE_THRESHOLDS;

  if (broodFrames && broodFrames > 0 && broodFrames < 10) {
    // Skaler tersklene proporsjonalt med koloniens størrelse
    const scale = broodFrames / 10;
    thresholds = BASE_THRESHOLDS.map((t) => ({
      ...t,
      max: t.max === Infinity ? Infinity : Math.max(1, t.max * scale),
    }));
  }

  const t = thresholds.find((r) => count <= r.max) ?? thresholds[thresholds.length - 1];
  const meta = RISK_META[t.level];

  // Tilpass advarsel basert på koloniens størrelse
  let advice = t.advice;
  if (broodFrames && broodFrames > 0) {
    const bees = estimateBeePopulation(broodFrames);
    const ratio = bees > 0 ? (count / bees) * 1000 : 0;
    if (t.level === "high") {
      advice = `Behandling anbefales! Estimert ${bees.toLocaleString("nb-NO")} bier, ~${ratio.toFixed(1)} midd per 1000 bier. Dette er en AI-forutsigelse, ikke et medisinsk råd. Rådfør deg med kursvenn.`;
    } else if (t.level === "moderate") {
      advice = `Middels antall. Estimert ${bees.toLocaleString("nb-NO")} bier. Observer neste uke og vurder behandling.`;
    } else {
      advice = `Lavt antall midd. Estimert ${bees.toLocaleString("nb-NO")} bier. Fortsett overvåking.`;
    }
  }

  return { level: t.level, label: meta.label, color: meta.color, advice };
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
 * @param broodFrames - (valgfritt) bistyrke (yngelrammer) for å justere
 *                      risikovurderingen etter koloniens størrelse.
 * @returns `VarroaScanResult` med risiko og konfidens
 * @throws Error hvis API-et svarer med feil
 */
export async function scanVarroaImage(
  imageUrl: string,
  imagePath?: string,
  broodFrames?: number | null,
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
    risk: computeRisk(Number(data?.count ?? 0), broodFrames),
    scannedAt: new Date().toISOString(),
  };
}
