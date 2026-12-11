/**
 * LEK-VarroaScan™ — klient-side bildebehandling.
 *
 * Inneholder:
 *   - Komprimering før opplasting (gjer skanningen rask: 8 MB → ~400 KB)
 *   - Kvalitetssjekk (skarphet, størrelse, jevnhet) — unngå å sende dårlige
 *     bilder til Roboflow og betale for meningsløse resultater.
 *   - Annotering: tegne AI-boksene på bildet slik at birøkteren kan se hva
 *     modellen fant, og slik at vi kan lagre det annoterte bildet i inspeksjonen.
 *
 * Portet og tilpasset fra vår egen LEK_VarroaScan (src/lib/imageQuality.ts).
 * Ren TypeScript, ingen React-avhengighet. Kjøres i nettleseren.
 */

import type { BoundingBox } from "../vision/types";

// ── Typer ──────────────────────────────────────────────────────────────────

export type ImageQualityMetrics = {
  width: number;
  height: number;
  laplacianVariance: number;
  grayscaleStdDev: number;
};

export type ImageQualityResult = {
  pass: boolean;
  level: "ok" | "warning" | "block";
  message: string;
  quality: ImageQualityMetrics;
};

export type AnnotatedImageResult = {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
};

// ── Konstanter (fra vår LEK-VarroaScan™) ───────────────────────────────────

const MIN_WIDTH = 1024;
const MIN_HEIGHT = 768;
const BLUR_VARIANCE_BLOCK = 50;
const BLUR_VARIANCE_WARNING = 100;
const UNIFORM_STDDEV_BLOCK = 12;
const DOWNSAMPLE_MAX_W = 256;

// Komprimeringsinnstillinger — valgt for å holde Roboflow-tiden lav.
const COMPRESS_MAX_DIM = 2048;
const COMPRESS_JPEG_QUALITY = 0.85;

// Farge for konfidens-nivåene i annoteringen.
const CONFIDENCE_COLORS = {
  high: "#22c55e",   // grønn: > 0.8
  medium: "#f59e0b", // gul: 0.5 – 0.8
  low: "#ef4444",    // rød: < 0.5
};

// ── Hjelpere ───────────────────────────────────────────────────────────────

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Kunne ikke lese bildefil."));
    };
    img.src = url;
  });
}

function revokeIfBlob(img: HTMLImageElement) {
  if (img.src.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(img.src);
    } catch {
      // ignore
    }
  }
}

function downsampleToGrayscale(
  img: HTMLImageElement,
  maxW: number,
): { gray: Uint8ClampedArray; w: number; h: number } {
  const ratio = img.width / img.height;
  const w = Math.min(maxW, img.width);
  const h = Math.round(w / ratio);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Fant ikke canvas context.");
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4]!;
    const g = data[i * 4 + 1]!;
    const b = data[i * 4 + 2]!;
    gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  return { gray, w, h };
}

function laplacianVariance(gray: Uint8ClampedArray, w: number, h: number): number {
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

function grayscaleStdDev(gray: Uint8ClampedArray): number {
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

// ── Offentlige funksjoner ──────────────────────────────────────────────────

/**
 * Komprimerer bildet i nettleseren før opplasting.
 * Max 2048 px langs kant, JPEG kvalitet 0.85.
 * Gjer typisk et 8 MB mobilfoto om til ~400 KB, slik at opplasting +
 * Roboflow-nedlasting går fra ~25 s til ~1 s.
 */
export async function compressVarroaImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch {
    return file;
  }
  try {
    const longest = Math.max(img.width, img.height);
    if (longest <= 0) return file;
    const scale = Math.min(1, COMPRESS_MAX_DIM / longest);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // Hvit bakgrunn for transparente PNG-er som konverteres til JPEG.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", COMPRESS_JPEG_QUALITY),
    );
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${base}.jpg`, {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    revokeIfBlob(img);
  }
}

/**
 * Sjekker bildet før det sendes til Roboflow:
 *   - Minimumsstørrelse 1024×768
 *   - Ikke for uskarp (Laplacian-varians)
 *   - Ikke for jevnt (tomt område / finger foran linsen)
 *
 * Returnerer `pass: false` med `level: "block"` hvis bildet ikke kan brukes,
 * `level: "warning"` hvis det kan sendes men bør forbedres.
 */
export async function validateVarroaImage(file: File): Promise<ImageQualityResult> {
  const img = await loadImage(file);
  try {
    const width = img.width;
    const height = img.height;

    if (width < MIN_WIDTH || height < MIN_HEIGHT) {
      return {
        pass: false,
        level: "block",
        message: `Bildet er for lite (${width}×${height} px). Minimum ${MIN_WIDTH}×${MIN_HEIGHT} px. Ta et nytt, større bilde.`,
        quality: { width, height, laplacianVariance: 0, grayscaleStdDev: 0 },
      };
    }

    const { gray, w, h } = downsampleToGrayscale(img, DOWNSAMPLE_MAX_W);
    const variance = laplacianVariance(gray, w, h);
    const stddev = grayscaleStdDev(gray);

    if (stddev < UNIFORM_STDDEV_BLOCK) {
      return {
        pass: false,
        level: "block",
        message:
          "Ingen bildeinnhold funnet (for jevnt lys/mønster). Sannsynligvis finger foran linsen eller tomt område. Ta et nytt bilde.",
        quality: { width, height, laplacianVariance: variance, grayscaleStdDev: stddev },
      };
    }

    if (variance < BLUR_VARIANCE_BLOCK) {
      return {
        pass: false,
        level: "block",
        message:
          "Bildet er for uskarpt. Ta et nytt bilde med bedre fokus for nøyaktige resultater.",
        quality: { width, height, laplacianVariance: variance, grayscaleStdDev: stddev },
      };
    }

    if (variance < BLUR_VARIANCE_WARNING) {
      return {
        pass: true,
        level: "warning",
        message:
          "Bildet er litt uskarpt. Du kan sende det, men et skarpere bilde gir bedre resultat.",
        quality: { width, height, laplacianVariance: variance, grayscaleStdDev: stddev },
      };
    }

    return {
      pass: true,
      level: "ok",
      message: "Bildekvaliteten er bra.",
      quality: { width, height, laplacianVariance: variance, grayscaleStdDev: stddev },
    };
  } finally {
    revokeIfBlob(img);
  }
}

function confidenceColor(confidence: number): string {
  // Terskler fra LEK-VarroaScan™ (varroaTypes.ts → getConfidenceLevel)
  if (confidence >= 0.85) return CONFIDENCE_COLORS.high;
  if (confidence >= 0.6) return CONFIDENCE_COLORS.medium;
  return CONFIDENCE_COLORS.low;
}

/**
 * Tegner AI-boksene på bildet og returnerer både en Blob (for opplasting)
 * og en dataURL (for umiddelbar forhåndsvisning i nettleseren).
 *
 * Koordinatene i `BoundingBox` er i piksler på ORIGINALbildet (øvre venstre
 * hjørne), så vi tegner i full oppløsning og lar nettleseren skalere ved visning.
 */
export async function annotateVarroaImage(
  source: File | string,
  boxes: BoundingBox[],
): Promise<AnnotatedImageResult> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Kunne ikke laste bilde for annotering."));
    img.src = typeof source === "string" ? source : URL.createObjectURL(source);
  });

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Fant ikke canvas context.");

  ctx.drawImage(img, 0, 0, width, height);

  // Teinnstillinger for boksene.
  ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) / 400));
  ctx.font = `${Math.max(12, Math.round(Math.min(width, height) / 60))}px sans-serif`;

  for (const box of boxes) {
    const color = confidenceColor(box.confidence ?? 0);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.strokeRect(box.x, box.y, box.width, box.height);

    // Konfidens-etikett i øvre venstre hjørne av boksen.
    const pct = Math.round((box.confidence ?? 0) * 100);
    const label = `${pct}%`;
    const metrics = ctx.measureText(label);
    const padX = 4;
    const padY = 2;
    const labelW = metrics.width + padX * 2;
    const labelH = parseInt(ctx.font, 10) + padY * 2;
    let labelY = box.y - labelH;
    if (labelY < 0) labelY = box.y;
    ctx.fillRect(box.x, labelY, labelW, labelH);
    ctx.fillStyle = "#000000";
    ctx.fillText(label, box.x + padX, labelY + labelH - padY - 2);
  }

  // Bare rens hvis vi laget en blob-URL.
  if (typeof source !== "string" && img.src.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(img.src);
    } catch {
      // ignore
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Kunne ikke lage annotert bilde."))), "image/jpeg", 0.9);
  });

  const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
  return { blob, dataUrl, width, height };
}
