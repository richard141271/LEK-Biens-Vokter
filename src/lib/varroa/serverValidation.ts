/**
 * LEK-VarroaScan™ — server-side bildevalidering.
 *
 * Bruker sharp til å validere bilder før de sendes til Roboflow, slik at
 * vi ikke betaler for meningsløse skanninger av dårlige/uklare bilder
 * eller bilder som ikke er bunnbrett.
 *
 * Speilet klient-valideringen i imageProcessing.ts, men kjører på serveren
 * slik at API-kall ikke kan omgå valideringen.
 */

import sharp from "sharp";

// ── Konstanter (samme som klient-side) ─────────────────────────────────────

const MIN_WIDTH = 1024;
const MIN_HEIGHT = 768;
const BLUR_VARIANCE_BLOCK = 50;
const UNIFORM_STDDEV_BLOCK = 12;
const DOWNSAMPLE_MAX_W = 256;

// Maks filstørrelse vi godtar (etter klient-komprimering).
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const MIN_FILE_SIZE = 10 * 1024; // 10 KB

export type ServerQualityResult = {
  pass: boolean;
  message: string;
  width?: number;
  height?: number;
};

/**
 * Validerer et bilde (Buffer) før Roboflow-analyse.
 *
 * Sjekker:
 *   - Filstørrelse (min/max)
 *   - Minimumsdimensjoner (1024×768)
 *   - Ikke for uskarp (Laplacian-varians)
 *   - Ikke for jevnt (tomt område / finger foran linsen)
 *
 * Returnerer `pass: false` med en brukervennlig melding hvis bildet avvises.
 */
export async function validateVarroaImageServer(buffer: Buffer): Promise<ServerQualityResult> {
  // 1. Filstørrelse
  if (buffer.length < MIN_FILE_SIZE) {
    return { pass: false, message: "Bildet er for lite. Ta et nytt bilde med høyere oppløsning." };
  }
  if (buffer.length > MAX_FILE_SIZE) {
    return { pass: false, message: "Bildet er for stort. Maks 10 MB." };
  }

  // 2. Metadata + dimensjoner
  let metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    return { pass: false, message: "Kunne ikke lese bildet. Sørg for at det er en gyldig bildefil." };
  }

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;

  if (width < MIN_WIDTH || height < MIN_HEIGHT) {
    return {
      pass: false,
      message: `Bildet er for lite (${width}×${height} px). Minimum ${MIN_WIDTH}×${MIN_HEIGHT} px. Ta et nytt, større bilde.`,
    };
  }

  // 3. Konverter til gråskala + nedskaler for rask analyse
  let rawBuffer: Buffer;
  try {
    rawBuffer = await sharp(buffer)
      .grayscale()
      .resize({ width: DOWNSAMPLE_MAX_W, withoutEnlargement: true })
      .raw()
      .toBuffer();
  } catch {
    return { pass: false, message: "Kunne ikke behandle bildet." };
  }

  // Bredde/høyde etter nedskalering
  const ratio = width / height;
  const w = Math.min(DOWNSAMPLE_MAX_W, width);
  const h = Math.round(w / ratio);
  const pixels = rawBuffer.length;

  // 4. Std-dev (jevnhet) — hvis for lav: tomt område / finger foran linsen
  const stddev = grayscaleStdDev(rawBuffer);
  if (stddev < UNIFORM_STDDEV_BLOCK) {
    return {
      pass: false,
      message:
        "Ingen bildeinnhold funnet (for jevnt lys/mønster). Sannsynligvis finger foran linsen eller tomt område. Ta et nytt bilde.",
    };
  }

  // 5. Laplacian-varians (skarphet)
  const variance = laplacianVariance(rawBuffer, w, h);
  if (variance < BLUR_VARIANCE_BLOCK) {
    return {
      pass: false,
      message: "Bildet er for uskarpt. Ta et nytt bilde med bedre fokus for nøyaktige resultater.",
    };
  }

  // 6. Bunnbrett-deteksjon: sjekk at bildet er dominert av en grå/metallisk
  //    flate (lav fargemetning). Avviser åpenbare ikke-bunnbrett som mennesker,
  //    dyr, egg, skog, biler osv. som har betydelig farge.
  let colorBuffer: Buffer;
  try {
    colorBuffer = await sharp(buffer)
      .resize({ width: 128, withoutEnlargement: true })
      .raw()
      .toBuffer();
  } catch {
    return { pass: false, message: "Kunne ikke behandle bildet." };
  }
  const cw = 128;
  const ch = Math.round(cw / ratio);
  const boardCheck = isLikelyBottomBoard(colorBuffer, cw, ch);
  if (!boardCheck.pass) {
    return {
      pass: false,
      message:
        "Bildet er for uskarpt, eller ikke et bunnbrett. Ta et nytt bilde med bedre fokus for nøyaktige resultater.",
    };
  }

  return {
    pass: true,
    message: "Bildekvaliteten er bra.",
    width,
    height,
  };
}

// ── Hjelpere (speiler klient-side logikk) ──────────────────────────────────

function grayscaleStdDev(gray: Buffer): number {
  if (gray.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i]!;
  const mean = sum / gray.length;
  let sqSum = 0;
  for (let i = 0; i < gray.length; i++) {
    const d = gray[i]! - mean;
    sqSum += d * d;
  }
  return Math.sqrt(sqSum / gray.length);
}

function laplacianVariance(gray: Buffer, w: number, h: number): number {
  const KERNEL = [
    [0, 1, 0],
    [1, -4, 1],
    [0, 1, 0],
  ] as const;
  const result: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let v = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const px = x + kx;
          const py = y + ky;
          v += gray[py * w + px]! * KERNEL[ky + 1]![kx + 1]!;
        }
      }
      result.push(v);
    }
  }
  if (result.length === 0) return 0;
  const mean = result.reduce((a, b) => a + b, 0) / result.length;
  const variance =
    result.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / result.length;
  return variance;
}

// ── Bunnbrett-deteksjon ────────────────────────────────────────────────────

/**
 * Sjekker om bildet sannsynligvis er et bunnbrett.
 *
 * Et bunnbrett (metall eller limplate) preges av:
 *   1. Én dominerende overflatefarge (grå metall, hvit plast, osv.)
 *   2. Lav gjennomsnittlig fargemetning (ikke et farget bilde av skog, mennesker, biler)
 *   3. Minst 10 % grå/hvite piksler (selve brett-overflaten)
 *   4. Farget avfall/midd er jevnt fordelt over overflaten, ikke samlet i store
 *      klumper (som f.eks. vaktelegg-egg eller et enkelt stort objekt)
 *   5. Ingen stor sammenhengende varmfarget region (bål, flammer, lyspærer)
 *   6. Lav farge-entropi (bunnbrett har få dominerende farger, ikke et kaotisk
 *      bilde med mange forskjellige farger som byrom, landskap, mennesker)
 *
 * Terskler er kalibrert mot 15+ ekte bilder og holdt løse slik at ekte
 * bunnbrett (både rene, skitne, grå og hvite) godkjennes.
 */
function isLikelyBottomBoard(rgb: Buffer, w: number, h: number): { pass: boolean } {
  const pixelCount = w * h;

  // Fargehistogram (4 nivåer per kanal → 64 binner) for å finne dominerende farge.
  const bins = new Array(64).fill(0) as number[];
  let satSum = 0;
  let lowSatCount = 0;
  const satArr = new Float32Array(pixelCount);
  const isWarm = new Uint8Array(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const r = rgb[i * 3]!;
    const g = rgb[i * 3 + 1]!;
    const b = rgb[i * 3 + 2]!;

    const rBin = Math.min(3, r >> 6);
    const gBin = Math.min(3, g >> 6);
    const bBin = Math.min(3, b >> 6);
    bins[rBin * 16 + gBin * 4 + bBin]++;

    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    const sat = max === 0 ? 0 : (max - min) / max;
    satArr[i] = sat;
    satSum += sat;
    if (sat < 0.15) lowSatCount++;

    // Varmfarget piksel (rød/oransje/gul, metnet, lys) — bål, flammer, osv.
    const max8 = Math.max(r, g, b);
    const min8 = Math.min(r, g, b);
    const sat8 = max8 === 0 ? 0 : (max8 - min8) / max8;
    if (r > g && r > b && sat8 > 0.45 && max8 / 255 > 0.35) isWarm[i] = 1;
  }

  // 1. Dominerende farge må dekke minst 15 % av bildet (brett-overflaten).
  let maxBin = 0;
  for (let i = 0; i < bins.length; i++) {
    if (bins[i]! > maxBin) maxBin = bins[i]!;
  }
  const top1 = maxBin / pixelCount;
  if (top1 < 0.15) return { pass: false };

  // 2. Ikke for farget (skiller ut skog, mennesker, biler, hus med mye farge).
  const avgSat = satSum / pixelCount;
  if (avgSat > 0.40) return { pass: false };

  // 3. Minst 10 % grå/hvite piksler (selve brett-overflaten må vises).
  const lowSatRatio = lowSatCount / pixelCount;
  if (lowSatRatio < 0.10) return { pass: false };

  // 4. Farget innhold må være jevnt fordelt (ikke samlet i store klumper).
  const GRID = 5;
  const cellW = w / GRID;
  const cellH = h / GRID;
  const cellObj = new Array(GRID * GRID).fill(0) as number[];
  const cellTot = new Array(GRID * GRID).fill(0) as number[];
  const SAT_THRESH = 0.20;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = Math.min(GRID - 1, Math.floor(x / cellW));
      const gy = Math.min(GRID - 1, Math.floor(y / cellH));
      const idx = gy * GRID + gx;
      cellTot[idx]++;
      if (satArr[y * w + x]! > SAT_THRESH) cellObj[idx]++;
    }
  }

  const ratios: number[] = [];
  for (let i = 0; i < cellObj.length; i++) {
    ratios.push(cellObj[i]! / (cellTot[i] || 1));
  }
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  const variance =
    ratios.reduce((acc, r) => acc + (r - mean) * (r - mean), 0) / ratios.length;
  const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;

  if (cv > 0.85) return { pass: false };

  // 5. Ingen stor sammenhengende varmfarget region (bål, flammer, osv.).
  //    Finn største sammenhengende region av varmfargede piksler (4-vekt).
  const visited = new Uint8Array(pixelCount);
  let largestWarm = 0;
  for (let i = 0; i < pixelCount; i++) {
    if (isWarm[i] && !visited[i]) {
      const queue: number[] = [i];
      visited[i] = 1;
      let size = 0;
      while (queue.length) {
        const p = queue.pop()!;
        size++;
        const x = p % w;
        const y = (p / w) | 0;
        if (x > 0 && isWarm[p - 1] && !visited[p - 1]) {
          visited[p - 1] = 1;
          queue.push(p - 1);
        }
        if (x < w - 1 && isWarm[p + 1] && !visited[p + 1]) {
          visited[p + 1] = 1;
          queue.push(p + 1);
        }
        if (y > 0 && isWarm[p - w] && !visited[p - w]) {
          visited[p - w] = 1;
          queue.push(p - w);
        }
        if (y < h - 1 && isWarm[p + w] && !visited[p + w]) {
          visited[p + w] = 1;
          queue.push(p + w);
        }
      }
      if (size > largestWarm) largestWarm = size;
    }
  }
  if (largestWarm / pixelCount > 0.015) return { pass: false };

  // 6. Lav farge-entropi (bunnbrett har få dominerende farger).
  //    Et kaotisk bilde (byrom, landskap, mennesker) har høy entropi.
  let entropy = 0;
  for (let i = 0; i < bins.length; i++) {
    const p = bins[i]! / pixelCount;
    if (p > 0) entropy -= p * Math.log2(p);
  }
  if (entropy > 4.5) return { pass: false };

  return { pass: true };
}
