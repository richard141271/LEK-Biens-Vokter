/**
 * LEK-VarroaScan™ — ML-basert bunnbrett-deteksjon.
 *
 * Bruker en pre-trained CLIP-modell (Xenova/clip-vit-base-patch32) til å
 * trekke ut en 512-dim "fingeravtrykk" (embedding) av hvert bilde.
 * Nye bilder sammenlignes med et referansesett av kjente bunnbrett via
 * cosine-likhet. Hvis gjennomsnittlig likhet mot de nærmeste referansene
 * er over terskelen, godkjennes bildet som bunnbrett.
 *
 * Dette er mer robust enn piksel-basert heuristikk fordi CLIP forstår
 * det semantiske innholdet i bildet (skog, bål, hund, hus ≠ bunnbrett).
 *
 * Referansene lagres i databasen (bottom_board_references) slik at admin
 * kan legge til/fjerne referanser etterhvert som flere bilder skannes.
 */

// Merk: @xenova/transformers importeres DYNAMISKT (se getExtractor/extractEmbedding)
// for å unngå at onnxruntime-node lastes under Next.js-bygging.
// onnxruntime-node krever glibc og fungerer ikke på Alpine.
import type { ImageFeatureExtractionPipeline } from "@xenova/transformers";
import { createAdminClient } from "@/utils/supabase/admin";

// ── Runtime: bytt onnxruntime-node med onnxruntime-web (WASM) ──────────────
// På Alpine mangler glibc, så den native onnxruntime-node kan ikke lastes.
// Vi hører inn i Node sin modul-oppløsning og omdirigerer onnxruntime-node
// til onnxruntime-web (som bruker WASM og fungerer på Alpine).
// Dette gjøres først (før dynamisk import av @xenova/transformers).
import Module from "module";

const _originalResolve = (Module as any)._resolveFilename;
if (_originalResolve && !(Module as any)._bbPatched) {
  (Module as any)._resolveFilename = function (
    request: string,
    ...args: any[]
  ) {
    if (request === "onnxruntime-node") {
      request = "onnxruntime-web";
    }
    return _originalResolve.call(this, request, ...args);
  };
  (Module as any)._bbPatched = true;
}

// ── Konfigurasjon ──────────────────────────────────────────────────────────

/** CLIP-modell som brukes til feature extraction. */
const MODEL_NAME = "Xenova/clip-vit-base-patch32";

/** Embedding-dimensjonen til CLIP ViT-B/32. */
export const EMBEDDING_DIM = 512;

/**
 * Terskel for å godkjenne et bilde som bunnbrett.
 *
 * Basert på testing med 15+ bilder:
 *   - Ekte bunnbrett:        0.80 – 0.86 gjennomsnittlig likhet
 *   - Egg / makro av midd:   0.66 – 0.68
 *   - Bål / hund / landskap: 0.45 – 0.53
 *
 * Terskel 0.72 gir et trygt mellomrom. Justeres dersom fremtidige
 * tester viser at ekte bunnbrett får lavere enn 0.72.
 */
const SIMILARITY_THRESHOLD = 0.72;

/** Antall nærmeste referanser som brukes til gjennomsnittlig likhet. */
const TOP_K = 5;

// ── Modell (lazy, singleton) ───────────────────────────────────────────────

type ExtractorPipeline = ImageFeatureExtractionPipeline;

let extractorPromise: Promise<ExtractorPipeline> | null = null;

function getExtractor(): Promise<ExtractorPipeline> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline } = await import("@xenova/transformers");
      return (await pipeline("image-feature-extraction", MODEL_NAME)) as ExtractorPipeline;
    })().catch((err) => {
      // Nullstill ved feil slik at vi kan prøve igjen.
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
}

// ── Referanse-cache ────────────────────────────────────────────────────────

type ReferenceEmbedding = {
  id: string;
  image_path: string;
  embedding: Float32Array;
};

let referenceCache: ReferenceEmbedding[] | null = null;
let referenceCacheAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutter

/**
 * Henter alle referanse-embeddings fra databasen (med minne-cache).
 *
 * Hvis `forceRefresh` er true, lastes cache på nytt selv hvis den
 * fortsatt er gyldig (brukes når admin legger til/fjerner referanser).
 */
export async function getReferenceEmbeddings(
  forceRefresh = false,
): Promise<ReferenceEmbedding[]> {
  const now = Date.now();
  if (!forceRefresh && referenceCache && now - referenceCacheAt < CACHE_TTL_MS) {
    return referenceCache;
  }

  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("bottom_board_references")
    .select("id, image_path, embedding")
    .order("created_at", { ascending: true });

  if (error) {
    // Hvis cache finnes, bruk den selv om den er gammel.
    if (referenceCache) return referenceCache;
    throw error;
  }

  referenceCache = (data || []).map((row) => ({
    id: row.id,
    image_path: row.image_path,
    embedding: new Float32Array(row.embedding as number[]),
  }));
  referenceCacheAt = now;
  return referenceCache;
}

/** Tømmer referanse-cache (bruk når referanser endres). */
export function invalidateReferenceCache(): void {
  referenceCache = null;
}

// ── Embedding-uttrekking ───────────────────────────────────────────────────

/**
 * Trekker ut en normalisert 512-dim embedding fra et bilde (Buffer).
 *
 * @param buffer Rå bilde-buffer (JPG/PNG/WEBP)
 * @returns Float32Array med normalisert embedding (lengde 1)
 */
export async function extractEmbedding(buffer: Buffer): Promise<Float32Array> {
  const extractor = await getExtractor();
  // @xenova/transformers pipeline aksepterer enten en filbane-streng
  // eller en RawImage-instans. Vi konverterer Buffer → Uint8Array → Blob → RawImage.
  const { RawImage } = await import("@xenova/transformers");
  const blob = new Blob([new Uint8Array(buffer)]);
  const img = await RawImage.fromBlob(blob);
  const output = await extractor(img);
  const data = output.data as Float32Array;
  const emb = new Float32Array(EMBEDDING_DIM);
  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) {
    emb[i] = data[i]!;
    norm += emb[i]! * emb[i]!;
  }
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < EMBEDDING_DIM; i++) emb[i] = emb[i]! / norm;
  }
  return emb;
}

// ── Cosine-likhet ──────────────────────────────────────────────────────────

/**
 * Cosine-likhet mellom to embeddings.
 * Begge må være normaliserte (lengde 1) for korrekt resultat.
 */
function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
  }
  return dot;
}

// ── Hovedfunksjon: er dette et bunnbrett? ──────────────────────────────────

export type BottomBoardResult = {
  isBottomBoard: boolean;
  avgSimilarity: number;
  maxSimilarity: number;
  referenceCount: number;
};

/**
 * Avgjør om et bilde er et bunnbrett ved å sammenligne dets embedding
 * med referanse-bunnbrett i databasen.
 *
 * Strategi:
 *   1. Trekk ut embedding for bildet.
 *   2. Beregn cosine-likhet mot alle referanser.
 *   3. Ta gjennomsnittet av de TOP_K høyeste likhetene.
 *   4. Hvis gjennomsnittet > SIMILARITY_THRESHOLD → bunnbrett.
 *
 * Hvis det ikke finnes noen referanser ennå, returneres `isBottomBoard: true`
 * (vi kan ikke avslå bilder før vi har referanser å sammenligne med).
 */
export async function classifyBottomBoard(buffer: Buffer): Promise<BottomBoardResult> {
  const references = await getReferenceEmbeddings();
  console.log(`[bbClassifier] references loaded: ${references.length}`);

  // Ingen referanser ennå — kan ikke klassifisere, godkjenn (fallback).
  if (references.length === 0) {
    return {
      isBottomBoard: true,
      avgSimilarity: 0,
      maxSimilarity: 0,
      referenceCount: 0,
    };
  }

  const embedding = await extractEmbedding(buffer);
  console.log(`[bbClassifier] embedding extracted, dim=${embedding.length}`);

  const similarities: number[] = [];
  for (const ref of references) {
    similarities.push(cosineSimilarity(embedding, ref.embedding));
  }

  // Sorter synkende og ta gjennomsnitt av topp-K.
  similarities.sort((a, b) => b - a);
  const k = Math.min(TOP_K, similarities.length);
  let sum = 0;
  for (let i = 0; i < k; i++) sum += similarities[i]!;
  const avgSimilarity = sum / k;
  const maxSimilarity = similarities[0]!;

  console.log(
    `[bbClassifier] avg=${avgSimilarity.toFixed(3)} max=${maxSimilarity.toFixed(3)} ` +
      `top5=${similarities.slice(0, 5).map((s) => s.toFixed(2)).join(",")} ` +
      `→ ${avgSimilarity >= SIMILARITY_THRESHOLD ? "BUNNBRETT" : "IKKE bunnbrett"}`,
  );

  return {
    isBottomBoard: avgSimilarity >= SIMILARITY_THRESHOLD,
    avgSimilarity,
    maxSimilarity,
    referenceCount: references.length,
  };
}
