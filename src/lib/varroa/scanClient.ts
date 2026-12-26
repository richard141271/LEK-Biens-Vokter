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
 * midd-antall er proporsjonalt farligere. For større kolonier skaleres opp.
 *
 * Faglig kilde: Terskler basert på praksis fra norsk birøkteropplæring
 * (Mattilsynet / Norges Birøkterlag). Bunnbrett-metoden måler mid som fall
 * ut over 24t. Over ~20 mid/24t regnes som behandlingsverdig i
 * produksjonssesongen. Mer info: Mattilsynets veiledning for varroabehandling.
 */
const BASE_THRESHOLDS: { max: number; level: VarroaRiskLevel; advice: string }[] = [
  { max: 3, level: "low", advice: "Lavt antall midd. Fortsett overvåking." },
  { max: 19, level: "moderate", advice: "Middels antall – observer neste uke og vurder behandling." },
  { max: Infinity, level: "high", advice: "Behandling anbefales! Dette er en AI-forutsigelse, ikke et medisinsk råd. Rådfør deg med kursvenn." },
];

/**
 * Minimum liggetid før vi normaliserer midd-antallet til per-24t.
 * Under denne grensen er normaliseringen meningsløs (f.eks. 13 mid på
 * 10 sekunder → 13 / (10/3600/24) ≈ 112 000 per døgn, absurd høyt).
 */
const MIN_EXPOSURE_HOURS = 6;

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
 * Beregner risikonivå basert på antall midd, justert for bier-populasjon
 * og liggetid.
 *
 * Tersklene er opprinnelig kalibrert for ~10 yngelrammer og 24 timer
 * liggetid. For mindre kolonier skaleres tersklene proporsjonalt ned.
 * Hvis exposureHours er oppgitt, normaliseres antallet til per 24t.
 *
 * @param count - antall midd funnet
 * @param broodFrames - bistyrke (yngelrammer), hvis kjent
 * @param exposureHours - hvor lenge bunnbrettet har ligget (timer), hvis kjent
 */
export function computeRisk(
  count: number,
  broodFrames?: number | null,
  exposureHours?: number | null,
): VarroaRisk {
  // Normaliser til per 24t KUN når brettet har ligget lenge nok til at det
  // er meningsfylt. Under MIN_EXPOSURE_HOURS bruker vi rått antall og advarer.
  const exposureIsValid =
    exposureHours != null && Number.isFinite(exposureHours) && exposureHours >= MIN_EXPOSURE_HOURS;
  let normalizedCount = count;
  if (exposureIsValid) {
    normalizedCount = count / ((exposureHours as number) / 24);
  }

  let thresholds = BASE_THRESHOLDS;

  if (broodFrames && broodFrames > 0) {
    // Skaler tersklene proporsjonalt med koloniens størrelse.
    // Tersklene er kalibrert for ~10 yngelrammer.
    //   < 10 rammer → strengere tersler (mindre koloni, samme midd = verre)
    //   > 10 rammer → løssere tersler (større koloni, tåler mer)
    const scale = broodFrames / 10;
    thresholds = BASE_THRESHOLDS.map((t) => ({
      ...t,
      max: t.max === Infinity ? Infinity : Math.max(0.5, t.max * scale),
    }));
  }

  const t = thresholds.find((r) => normalizedCount <= r.max) ?? thresholds[thresholds.length - 1];
  const meta = RISK_META[t.level];

  // Bruk DET SAMME tallet (normalizedCount) for både risiko og ratio,
  // slik at "midd per 1000 bier" alltid stemmer med det viste antallet.
  const bees = broodFrames && broodFrames > 0 ? estimateBeePopulation(broodFrames) : null;
  const ratio = bees && bees > 0 ? (normalizedCount / bees) * 1000 : 0;

  // Bygg advarsel — alltid konsistent med normalizedCount
  let advice = t.advice;
  const shortExposure =
    exposureHours != null && Number.isFinite(exposureHours) && exposureHours > 0 && !exposureIsValid;

  if (bees) {
    const ratioTxt = ratio.toFixed(1);
    if (t.level === "high") {
      advice = `Behandling anbefales! Estimert ${bees.toLocaleString("nb-NO")} bier, ~${ratioTxt} midd per 1000 bier. Dette er en AI-forutsigelse, ikke et medisinsk råd. Rådfør deg med kursvenn.`;
    } else if (t.level === "moderate") {
      advice = `Middels antall. Estimert ${bees.toLocaleString("nb-NO")} bier, ~${ratioTxt} midd per 1000 bier. Observer neste uke og vurder behandling.`;
    } else {
      advice = `Lavt antall midd. Estimert ${bees.toLocaleString("nb-NO")} bier, ~${ratioTxt} midd per 1000 bier. Fortsett overvåking.`;
    }
  }

  if (exposureIsValid) {
    advice += ` (Normalisert til ${normalizedCount.toFixed(1)} midd per 24t, målt over ${(exposureHours as number).toFixed(1)}t).`;
  } else if (shortExposure) {
    advice += ` (Brettet har bare ligget i ${(exposureHours as number).toFixed(1)}t — under ${MIN_EXPOSURE_HOURS}t normaliseres ikke tallet til per døgn. Antall vist er rå telling.)`;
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
 * @param exposureHours - (valgfritt) hvor lenge bunnbrettet har ligget (timer)
 *                        for å normalisere midd-antallet til per 24t.
 * @returns `VarroaScanResult` med risiko og konfidens
 * @throws Error hvis API-et svarer med feil
 */
export async function scanVarroaImage(
  imageUrl: string,
  imagePath?: string,
  broodFrames?: number | null,
  exposureHours?: number | null,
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
    risk: computeRisk(Number(data?.count ?? 0), broodFrames, exposureHours),
    scannedAt: new Date().toISOString(),
  };
}
