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
import { classifyBottomBoard } from "@/lib/varroa/bbClassifier";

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

  // 6. Bunnbrett-deteksjon (ML): bruk CLIP-embeddings til å avgjøre om
  //    bildet er et bunnbrett. Hvis det ikke finnes referanser ennå,
  //    godkjennes bildet (fallback).
  const bbResult = await classifyBottomBoard(buffer);
  if (!bbResult.isBottomBoard) {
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
